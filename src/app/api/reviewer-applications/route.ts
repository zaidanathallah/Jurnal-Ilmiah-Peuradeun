import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const affiliation = String(body.affiliation || "").trim();
    const country = String(body.country || "Indonesia").trim();
    const orcid = body.orcid ? String(body.orcid).trim() : null;
    const expertise = String(body.expertise || "").trim();
    const bio = body.bio ? String(body.bio).trim() : null;

    if (!fullName || !email || !affiliation || !expertise) {
      return NextResponse.json(
        { error: "Full name, email, affiliation, and research expertise are required." },
        { status: 400 }
      );
    }

    const app = await prisma.reviewerApplication.create({
      data: { fullName, email, affiliation, country, orcid, expertise, bio },
    });

    return NextResponse.json({ application: app }, { status: 201 });
  } catch (err) {
    console.error("[api/reviewer-applications POST]", err);
    return NextResponse.json({ error: "Failed to submit reviewer application." }, { status: 500 });
  }
}
