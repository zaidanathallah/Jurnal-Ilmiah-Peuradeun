import * as pdfjsLib from "/pdfjs/pdf.mjs";
import {
  EventBus,
  GenericL10n,
  PDFFindController,
  PDFLinkService,
  PDFViewer,
} from "/pdfjs/pdf_viewer.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.mjs";

const params = new URLSearchParams(window.location.search);
const rawFile = params.get("file") || "";

function resolveSafePdfUrl(input) {
  if (!input || !input.startsWith("/")) return null;
  if (
    input.startsWith("/index.php/jipeuradeun/article/download/") ||
    input.startsWith("/api/galleys/") ||
    input.startsWith("/uploads/")
  ) {
    return input;
  }
  return null;
}

const safeFileUrl = resolveSafePdfUrl(rawFile);
const downloadHref = safeFileUrl ? safeFileUrl.replace(/([?&])inline=1(&|$)/, "$1").replace(/[?&]$/, "") : "#";

const viewerContainer = document.getElementById("viewerContainer");
const sidebarToggle = document.getElementById("sidebarToggle");
const sidebarContainer = document.getElementById("sidebarContainer");
const thumbnailView = document.getElementById("thumbnailView");
const viewFind = document.getElementById("viewFind");
const findbar = document.getElementById("findbar");
const findInput = document.getElementById("findInput");
const findPrevious = document.getElementById("findPrevious");
const findNext = document.getElementById("findNext");
const findClose = document.getElementById("findClose");
const findResultsCount = document.getElementById("findResultsCount");
const prevBtn = document.getElementById("previous");
const nextBtn = document.getElementById("next");
const pageInput = document.getElementById("pageNumber");
const numPagesLabel = document.getElementById("numPages");
const zoomOutBtn = document.getElementById("zoomOut");
const zoomInBtn = document.getElementById("zoomIn");
const scaleSelect = document.getElementById("scaleSelect");
const rotateCwBtn = document.getElementById("rotateCw");
const printBtn = document.getElementById("printBtn");
const downloadBtn = document.getElementById("downloadBtn");
const loadingProgress = document.getElementById("loadingProgress");
const loadingBar = document.getElementById("loadingBar");
const errorMessage = document.getElementById("errorMessage");

downloadBtn.href = downloadHref;

if (!safeFileUrl) {
  loadingBar.style.display = "none";
  errorMessage.textContent = "Invalid or missing PDF galley path.";
  errorMessage.classList.remove("hidden");
} else {
  const eventBus = new EventBus();
  const linkService = new PDFLinkService({ eventBus });
  const findController = new PDFFindController({ eventBus, linkService });
  const pdfViewer = new PDFViewer({
    container: viewerContainer,
    eventBus,
    linkService,
    findController,
    imageResourcesPath: "/pdfjs/images/",
    l10n: new GenericL10n(),
  });
  linkService.setViewer(pdfViewer);

  let totalPages = 0;
  let pdfDoc = null;
  let thumbnailsBuilt = false;

  function updateNavButtons() {
    const cur = pdfViewer.currentPageNumber || 1;
    pageInput.value = String(cur);
    prevBtn.disabled = cur <= 1;
    nextBtn.disabled = cur >= totalPages;
    const thumbItems = thumbnailView.querySelectorAll(".thumbItem");
    thumbItems.forEach((el, idx) => {
      el.classList.toggle("selected", idx + 1 === cur);
    });
  }

  eventBus.on("pagesinit", () => {
    pdfViewer.currentScaleValue = scaleSelect.value || "auto";
    updateNavButtons();
  });

  eventBus.on("pagechanging", () => {
    updateNavButtons();
  });

  eventBus.on("scalechanging", (evt) => {
    if (evt.presetValue) {
      scaleSelect.value = evt.presetValue;
    }
  });

  eventBus.on("updatefindmatchescount", (evt) => {
    const total = evt.matchesCount?.total || 0;
    const current = evt.matchesCount?.current || 0;
    findResultsCount.textContent = total > 0 ? `${current} of ${total}` : "0 matches";
  });

  eventBus.on("updatefindcontrolstate", (evt) => {
    const total = evt.matchesCount?.total || 0;
    const current = evt.matchesCount?.current || 0;
    findResultsCount.textContent =
      evt.state === 1 ? "Not found" : total > 0 ? `${current} of ${total}` : "";
  });

  prevBtn.addEventListener("click", () => {
    if (pdfViewer.currentPageNumber > 1) {
      pdfViewer.currentPageNumber -= 1;
    }
  });

  nextBtn.addEventListener("click", () => {
    if (pdfViewer.currentPageNumber < totalPages) {
      pdfViewer.currentPageNumber += 1;
    }
  });

  pageInput.addEventListener("change", () => {
    const n = Number(pageInput.value);
    if (Number.isInteger(n) && n >= 1 && n <= totalPages) {
      pdfViewer.currentPageNumber = n;
    } else {
      pageInput.value = String(pdfViewer.currentPageNumber || 1);
    }
  });

  zoomInBtn.addEventListener("click", () => {
    const nextScale = Math.min(3.0, Number((pdfViewer.currentScale * 1.15).toFixed(2)));
    pdfViewer.currentScale = nextScale;
  });

  zoomOutBtn.addEventListener("click", () => {
    const nextScale = Math.max(0.4, Number((pdfViewer.currentScale / 1.15).toFixed(2)));
    pdfViewer.currentScale = nextScale;
  });

  scaleSelect.addEventListener("change", () => {
    pdfViewer.currentScaleValue = scaleSelect.value;
  });

  rotateCwBtn.addEventListener("click", () => {
    pdfViewer.pagesRotation = (pdfViewer.pagesRotation + 90) % 360;
  });

  printBtn.addEventListener("click", () => {
    const frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    frame.src = safeFileUrl;
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        window.open(safeFileUrl, "_blank", "noopener");
      }
      setTimeout(() => frame.remove(), 60000);
    };
    document.body.appendChild(frame);
  });

  function dispatchFind(type = "", findPreviousFlag = false) {
    const q = findInput.value || "";
    eventBus.dispatch("find", {
      source: window,
      type,
      query: q,
      phraseSearch: true,
      caseSensitive: false,
      highlightAll: true,
      findPrevious: findPreviousFlag,
    });
  }

  viewFind.addEventListener("click", () => {
    const isHidden = findbar.classList.toggle("hidden");
    viewFind.classList.toggle("toggled", !isHidden);
    viewFind.setAttribute("aria-expanded", String(!isHidden));
    if (!isHidden) {
      findInput.focus();
      findInput.select();
    }
  });

  findClose.addEventListener("click", () => {
    findbar.classList.add("hidden");
    viewFind.classList.remove("toggled");
    viewFind.setAttribute("aria-expanded", "false");
  });

  findInput.addEventListener("input", () => dispatchFind(""));
  findInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      dispatchFind("again", e.shiftKey);
    }
  });
  findNext.addEventListener("click", () => dispatchFind("again", false));
  findPrevious.addEventListener("click", () => dispatchFind("again", true));

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      findbar.classList.remove("hidden");
      viewFind.classList.add("toggled");
      findInput.focus();
      findInput.select();
    }
  });

  function buildThumbnailsLazy() {
    if (thumbnailsBuilt || !pdfDoc) return;
    thumbnailsBuilt = true;

    const io = new IntersectionObserver(
      async (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = entry.target;
          if (card.dataset.rendered === "1") continue;
          card.dataset.rendered = "1";
          const pageNo = Number(card.dataset.page);
          try {
            const page = await pdfDoc.getPage(pageNo);
            const vp0 = page.getViewport({ scale: 1 });
            const scale = 112 / vp0.width;
            const vp = page.getViewport({ scale });
            const canvas = card.querySelector("canvas");
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            const ctx = canvas.getContext("2d");
            if (ctx) {
              await page.render({ canvasContext: ctx, viewport: vp }).promise;
            }
          } catch {
            // ignore thumbnail render abort
          }
        }
      },
      { root: sidebarContainer, rootMargin: "150px" }
    );

    for (let i = 1; i <= totalPages; i++) {
      const item = document.createElement("div");
      item.className = "thumbItem" + (i === (pdfViewer.currentPageNumber || 1) ? " selected" : "");
      item.dataset.page = String(i);
      const canvas = document.createElement("canvas");
      canvas.className = "thumbCanvas";
      canvas.width = 112;
      canvas.height = 158;
      const lbl = document.createElement("div");
      lbl.className = "thumbLabel";
      lbl.textContent = String(i);
      item.appendChild(canvas);
      item.appendChild(lbl);
      item.addEventListener("click", () => {
        pdfViewer.currentPageNumber = i;
      });
      thumbnailView.appendChild(item);
      io.observe(item);
    }
  }

  sidebarToggle.addEventListener("click", () => {
    const isHidden = sidebarContainer.classList.toggle("hidden");
    sidebarToggle.classList.toggle("toggled", !isHidden);
    sidebarToggle.setAttribute("aria-expanded", String(!isHidden));
    if (!isHidden) {
      buildThumbnailsLazy();
    }
  });

  const loadingTask = pdfjsLib.getDocument({
    url: safeFileUrl,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
    disableAutoFetch: true,
    disableStream: false,
  });

  loadingTask.onProgress = (prog) => {
    if (prog.total > 0) {
      loadingProgress.style.width = `${Math.min(100, Math.round((prog.loaded / prog.total) * 100))}%`;
    }
  };

  loadingTask.promise
    .then((doc) => {
      pdfDoc = doc;
      totalPages = doc.numPages;
      pageInput.max = String(totalPages);
      numPagesLabel.textContent = `of ${totalPages}`;
      loadingProgress.style.width = "100%";
      setTimeout(() => {
        loadingBar.style.opacity = "0";
      }, 300);

      pdfViewer.setDocument(doc);
      linkService.setDocument(doc, null);
      updateNavButtons();
    })
    .catch((err) => {
      loadingBar.style.display = "none";
      errorMessage.textContent =
        "Unable to load PDF document cleanly: " + (err?.message || "Unknown error");
      errorMessage.classList.remove("hidden");
    });
}
