import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, execSync } from "node:child_process";
import AdmZip from "adm-zip";

const ROOT = process.cwd();
const STANDALONE_DIR = path.join(ROOT, ".next", "standalone");
const STATIC_DIR = path.join(ROOT, ".next", "static");
const PUBLIC_DIR = path.join(ROOT, "public");
const STAGING_DIR = path.join(ROOT, "deploy-cpanel");
const OUT_ZIP = path.join(ROOT, "deploy-cpanel.zip");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeTextLf(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content.replace(/\r\n/g, "\n"), "utf8");
}

function copyFileLf(src, dest) {
  const raw = fs.readFileSync(src, "utf8");
  writeTextLf(dest, raw);
}

function copyDirRecursive(src, dest, opts = {}) {
  const { skipRelPaths = [] } = opts;
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    const rel = path.relative(ROOT, srcPath).replace(/\\/g, "/");
    if (skipRelPaths.some((prefix) => rel === prefix || rel.startsWith(`${prefix}/`))) {
      continue;
    }
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, opts);
    } else if (entry.isSymbolicLink()) {
      const target = fs.readlinkSync(srcPath);
      fs.symlinkSync(target, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function stripEnvFiles(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      stripEnvFiles(p);
    } else if (/^\.env/i.test(entry.name) && entry.name !== ".env.example") {
      fs.rmSync(p, { force: true });
    }
  }
}

function runNpmPack(pkgSpecs, destDir) {
  const cmd = `npm pack ${pkgSpecs.map((s) => `"${s}"`).join(" ")}`;
  execSync(cmd, { cwd: destDir, stdio: "inherit" });
}

function main() {
  if (!fs.existsSync(path.join(STANDALONE_DIR, "server.js"))) {
    throw new Error("Missing .next/standalone/server.js. Run `npm run build` first.");
  }
  if (!fs.existsSync(STATIC_DIR)) {
    throw new Error("Missing .next/static directory. Run `npm run build` first.");
  }

  const rootPkg = readJson(path.join(ROOT, "package.json"));
  const sharpPkgPath = path.join(ROOT, "node_modules", "sharp", "package.json");
  const colourPkgPath = path.join(ROOT, "node_modules", "@img", "colour", "package.json");
  if (!fs.existsSync(sharpPkgPath)) {
    throw new Error("Missing node_modules/sharp/package.json. Run `npm install` first.");
  }
  if (!fs.existsSync(colourPkgPath)) {
    throw new Error("Missing node_modules/@img/colour/package.json. Run `npm install` first.");
  }

  const sharpPkg = readJson(sharpPkgPath);
  const colourPkg = readJson(colourPkgPath);
  const sharpVer = sharpPkg.version;
  const linuxSharpVer = sharpPkg.optionalDependencies?.["@img/sharp-linux-x64"] || sharpVer;
  const linuxLibvipsVer = sharpPkg.optionalDependencies?.["@img/sharp-libvips-linux-x64"];
  if (!linuxLibvipsVer) {
    throw new Error("Could not resolve @img/sharp-libvips-linux-x64 version from sharp/package.json.");
  }

  console.log("[pack:cpanel] Target versions:", {
    prisma: rootPkg.dependencies?.["@prisma/client"],
    sharp: sharpVer,
    sharpLinuxX64: linuxSharpVer,
    sharpLibvipsLinuxX64: linuxLibvipsVer,
    imgColour: colourPkg.version,
  });

  // 1. Clean previous staging & ZIP
  fs.rmSync(STAGING_DIR, { recursive: true, force: true });
  fs.rmSync(OUT_ZIP, { force: true });
  fs.mkdirSync(STAGING_DIR, { recursive: true });

  // 2. Copy Next standalone build & remove any traced .env files
  copyDirRecursive(STANDALONE_DIR, STAGING_DIR);
  stripEnvFiles(STAGING_DIR);
  if (fs.existsSync(path.join(ROOT, ".env.example"))) {
    copyFileLf(path.join(ROOT, ".env.example"), path.join(STAGING_DIR, ".env.example"));
  }
  if (fs.existsSync(path.join(STAGING_DIR, "server.js"))) {
    copyFileLf(path.join(STAGING_DIR, "server.js"), path.join(STAGING_DIR, "server.js"));
  }

  // 3. Ensure complete .next/static & public/ (excluding runtime user cover/media uploads)
  copyDirRecursive(STATIC_DIR, path.join(STAGING_DIR, ".next", "static"));
  fs.rmSync(path.join(STAGING_DIR, "public"), { recursive: true, force: true });
  copyDirRecursive(PUBLIC_DIR, path.join(STAGING_DIR, "public"), {
    skipRelPaths: ["public/uploads/covers", "public/uploads/media"],
  });

  // 4. Replace storage/ with clean empty directory structure so production uploads/cache are never overwritten
  const stagingStorage = path.join(STAGING_DIR, "storage");
  fs.rmSync(stagingStorage, { recursive: true, force: true });
  for (const sub of ["galleys", "manuscripts", "pdf-cache"]) {
    writeTextLf(path.join(stagingStorage, sub, ".gitkeep"), "");
  }

  // 5. Copy prisma schema & seed with LF endings
  const stagingPrisma = path.join(STAGING_DIR, "prisma");
  fs.mkdirSync(stagingPrisma, { recursive: true });
  copyFileLf(path.join(ROOT, "prisma", "schema.prisma"), path.join(stagingPrisma, "schema.prisma"));
  copyFileLf(path.join(ROOT, "prisma", "seed.ts"), path.join(stagingPrisma, "seed.ts"));

  // 6. Explicitly copy required Prisma query engines (debian-openssl-1.1.x & rhel-openssl-1.1.x + client runtime files)
  const localPrismaClientDir = path.join(ROOT, "node_modules", ".prisma", "client");
  const stagingPrismaClientDir = path.join(STAGING_DIR, "node_modules", ".prisma", "client");
  if (!fs.existsSync(localPrismaClientDir)) {
    throw new Error("Missing node_modules/.prisma/client. Run `npx prisma generate` first.");
  }
  copyDirRecursive(localPrismaClientDir, stagingPrismaClientDir);
  const keepEngineSet = new Set([
    "libquery_engine-debian-openssl-1.1.x.so.node",
    "libquery_engine-rhel-openssl-1.1.x.so.node",
  ]);
  for (const fileName of fs.readdirSync(stagingPrismaClientDir)) {
    if (fileName.endsWith(".node") && !keepEngineSet.has(fileName)) {
      fs.rmSync(path.join(stagingPrismaClientDir, fileName), { force: true });
    }
  }
  for (const reqEngine of keepEngineSet) {
    if (!fs.existsSync(path.join(stagingPrismaClientDir, reqEngine))) {
      throw new Error(`Missing required Linux Prisma engine: ${reqEngine}. Run npx prisma generate.`);
    }
  }

  // 7. Fetch & extract Linux x64 sharp + libvips binaries cleanly into staging node_modules/@img
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jip-sharp-linux-"));
  try {
    runNpmPack(
      [
        `@img/sharp-linux-x64@${linuxSharpVer}`,
        `@img/sharp-libvips-linux-x64@${linuxLibvipsVer}`,
      ],
      tmpDir
    );

    const imgDest = path.join(STAGING_DIR, "node_modules", "@img");
    fs.mkdirSync(imgDest, { recursive: true });

    // Remove Windows-only sharp binaries inside staging ZIP (never touching local node_modules)
    for (const winPkg of fs.readdirSync(imgDest)) {
      if (/^sharp-(?:libvips-)?win32-/i.test(winPkg)) {
        fs.rmSync(path.join(imgDest, winPkg), { recursive: true, force: true });
      }
    }

    const tgzFiles = fs.readdirSync(tmpDir).filter((f) => f.endsWith(".tgz"));
    for (const tgz of tgzFiles) {
      const targetSub = tgz.includes("libvips") ? "sharp-libvips-linux-x64" : "sharp-linux-x64";
      const extractDest = path.join(imgDest, targetSub);
      fs.mkdirSync(extractDest, { recursive: true });
      execFileSync("tar", ["-xzf", path.join(tmpDir, tgz), "-C", extractDest, "--strip-components=1"], {
        stdio: "inherit",
      });
    }

    // Ensure @img/colour is present in staging
    const colourDest = path.join(imgDest, "colour");
    fs.rmSync(colourDest, { recursive: true, force: true });
    copyDirRecursive(path.join(ROOT, "node_modules", "@img", "colour"), colourDest);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 8. Package staging folder into deploy-cpanel.zip with POSIX forward slashes
  const rootItems = fs
    .readdirSync(STAGING_DIR)
    .filter((name) => name !== "deploy-cpanel.zip")
    .sort();
  execFileSync("tar", ["-a", "-c", "-f", OUT_ZIP, ...rootItems], {
    cwd: STAGING_DIR,
    stdio: "inherit",
  });

  // 9. Verify ZIP integrity thoroughly
  const zip = new AdmZip(OUT_ZIP);
  const entries = zip.getEntries();
  const names = entries.map((e) => e.entryName);

  const envFilesFound = names.filter(
    (n) => /(^|\/)\.env/i.test(n) && n !== ".env.example" && !n.endsWith("/.env.example")
  );
  const backslashes = names.filter((n) => n.includes("\\"));
  const storageNonKeep = names.filter(
    (n) => n.startsWith("storage/") && !n.endsWith("/") && !n.endsWith("/.gitkeep")
  );

  const summary = {
    zipSizeBytes: fs.statSync(OUT_ZIP).size,
    zipSizeMB: Number((fs.statSync(OUT_ZIP).size / (1024 * 1024)).toFixed(2)),
    totalEntries: entries.length,
    hasBackslashes: backslashes.length,
    hasServerJs: names.includes("server.js"),
    hasNextStatic: names.some((n) => n.startsWith(".next/static/")),
    hasPublic: names.some((n) => n.startsWith("public/")),
    hasDebianOpenSsl11: names.includes(
      "node_modules/.prisma/client/libquery_engine-debian-openssl-1.1.x.so.node"
    ),
    hasRhelOpenSsl11: names.includes(
      "node_modules/.prisma/client/libquery_engine-rhel-openssl-1.1.x.so.node"
    ),
    sharpLinuxX64Version: readJson(
      path.join(STAGING_DIR, "node_modules", "@img", "sharp-linux-x64", "package.json")
    ).version,
    sharpLibvipsLinuxX64Version: readJson(
      path.join(STAGING_DIR, "node_modules", "@img", "sharp-libvips-linux-x64", "package.json")
    ).version,
    imgColourVersion: readJson(
      path.join(STAGING_DIR, "node_modules", "@img", "colour", "package.json")
    ).version,
    envFilesFound,
    storageUserFilesCount: storageNonKeep.length,
  };

  console.log("\n[pack:cpanel] ZIP AUDIT SUMMARY:");
  console.log(JSON.stringify(summary, null, 2));

  if (
    !summary.hasServerJs ||
    !summary.hasNextStatic ||
    !summary.hasPublic ||
    !summary.hasDebianOpenSsl11 ||
    !summary.hasRhelOpenSsl11 ||
    summary.envFilesFound.length > 0 ||
    summary.hasBackslashes > 0 ||
    summary.storageUserFilesCount > 0
  ) {
    throw new Error("[pack:cpanel] Package audit failed! Inspect summary above.");
  }
}

main();
