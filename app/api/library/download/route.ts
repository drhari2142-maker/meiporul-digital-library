
import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
} from "pdf-lib";

export const runtime = "nodejs";

// CONSENT NOTICE VERSION
// Change this version whenever the consent wording changes.
const CONSENT_NOTICE_VERSION = "2026-12-16-v1";

const CONSENT_NOTICE =
  "I understand that this PDF will be personalised with my full name, mobile number and unique Meiporul ID. These details will appear on the cover page and as identification watermarks throughout the PDF. I agree to use this personalised material for my individual study and understand that I must not share, upload, reproduce, sell or distribute it without authorisation.";

// Helper: wrap text within a specified width
function drawWrappedText(
  page: any,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: any,
  fontSize: number,
  lineHeight: number,
  color: any
) {
  const words = text.split(/\s+/);
  let line = "";
  let currentY = y;

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    const testWidth = font.widthOfTextAtSize(testLine, fontSize);

    if (testWidth > maxWidth && line) {
      page.drawText(line, {
        x,
        y: currentY,
        size: fontSize,
        font,
        color,
      });

      currentY -= lineHeight;
      line = word;
    } else {
      line = testLine;
    }
  }

  if (line) {
    page.drawText(line, {
      x,
      y: currentY,
      size: fontSize,
      font,
      color,
    });

    currentY -= lineHeight;
  }

  return currentY;
}

export async function POST(request: Request) {
  try {
    // 1. Verify logged-in student
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to download this PDF." },
        { status: 401 }
      );
    }

    // 2. Retrieve student profile
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, phone, student_code")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("PROFILE ERROR:", profileError);

      return NextResponse.json(
        { error: "Student profile could not be found." },
        { status: 404 }
      );
    }

    // 3. Validate PDF selection and consent
    const body = await request.json();

    const productId = body?.productId;
    const consentAccepted = body?.consentAccepted;
    const noticeVersion = body?.noticeVersion;

    if (typeof productId !== "string" || !productId.trim()) {
      return NextResponse.json(
        { error: "Invalid PDF selection." },
        { status: 400 }
      );
    }

    if (
      consentAccepted !== true ||
      noticeVersion !== CONSENT_NOTICE_VERSION
    ) {
      return NextResponse.json(
        {
          error:
            "Please review and accept the latest personalisation consent notice before downloading.",
        },
        { status: 403 }
      );
    }

    // 4. Create privileged server-side client
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      console.error("Supabase server configuration is missing.");

      return NextResponse.json(
        { error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const admin = createSupabaseClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 5. Retrieve published PDF
    const { data: product, error: productError } = await admin
      .from("pdf_products")
      .select("id, title, price_inr, original_file_path, is_published")
      .eq("id", productId)
      .eq("is_published", true)
      .maybeSingle();

    if (productError) {
      console.error("PDF PRODUCT ERROR:", productError);

      return NextResponse.json(
        { error: "Could not retrieve PDF details." },
        { status: 500 }
      );
    }

    if (!product) {
      return NextResponse.json(
        { error: "PDF not found or not published." },
        { status: 404 }
      );
    }

    // 6. Verify paid PDF entitlement
    // Free PDFs remain accessible without a purchase.
    if (Number(product.price_inr) > 0) {
      const { data: purchases, error: purchaseError } = await admin
        .from("purchases")
        .select("id")
        .eq("user_id", user.id)
        .eq("product_id", product.id)
        .eq("status", "paid")
        .limit(1);

      if (purchaseError) {
        console.error("PURCHASE ACCESS CHECK ERROR:", purchaseError);

        return NextResponse.json(
          { error: "Could not verify your purchase. Please try again." },
          { status: 500 }
        );
      }

      if (!purchases || purchases.length === 0) {
        return NextResponse.json(
          { error: "Please purchase this PDF before downloading." },
          { status: 402 }
        );
      }
    }

    // 7. RECORD STUDENT CONSENT IN SUPABASE
    // The server uses its own fixed notice text.
    // Browser-supplied notice text is never trusted.

    const { error: consentError } = await admin
      .from("pdf_consents")
      .upsert(
        {
          user_id: user.id,
          product_id: product.id,
          notice_version: CONSENT_NOTICE_VERSION,
          notice_text: CONSENT_NOTICE,
          consented_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id,product_id,notice_version",
        }
      );

    if (consentError) {
      console.error("PDF CONSENT RECORDING ERROR:", consentError);

      return NextResponse.json(
        {
          error:
            "Your consent could not be recorded. Please try again.",
        },
        { status: 500 }
      );
    }

    // 8. Verify original PDF exists
    if (!product.original_file_path) {
      return NextResponse.json(
        { error: "Original PDF file is missing." },
        { status: 404 }
      );
    }

    // 9. Download private original PDF
    const { data: originalFile, error: downloadError } =
      await admin.storage
        .from("original-pdfs")
        .download(product.original_file_path);

    if (downloadError || !originalFile) {
      console.error("ORIGINAL PDF ERROR:", downloadError);

      return NextResponse.json(
        { error: "Could not retrieve the original PDF." },
        { status: 500 }
      );
    }

    // 10. Load PDF and student details
    const pdf = await PDFDocument.load(
      await originalFile.arrayBuffer()
    );

    const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdf.embedFont(StandardFonts.Helvetica);

    const studentName = (
      profile.full_name ||
      user.user_metadata?.full_name ||
      "Student"
    ).replace(/[^\x20-\xFF]/g, "?");

    const studentPhone = (
      profile.phone ||
      user.user_metadata?.phone ||
      "Mobile unavailable"
    ).replace(/[^\x20-\xFF]/g, "?");

    const studentCode = (
      profile.student_code || "No ID"
    ).replace(/[^\x20-\xFF]/g, "?");

    // Keep references to original pages
    const originalPages = pdf.getPages();

    // 11. Document identification metadata
    pdf.setAuthor("Meiporul Digital Library");

    pdf.setSubject(
      `Personalised study material for ${studentName} - ${studentCode}`
    );

    pdf.setKeywords([
      "Meiporul",
      studentCode,
      studentName,
      studentPhone,
      product.title,
    ]);

    // 12. CREATE PERSONALISED COVER PAGE
    const coverWidth = 595.28;
    const coverHeight = 841.89;

    const cover = pdf.insertPage(0, [
      coverWidth,
      coverHeight,
    ]);

    // Meiporul colour palette
    const deepTeal = rgb(0.027, 0.247, 0.263);
    const teal = rgb(0.031, 0.498, 0.514);
    const mint = rgb(0.459, 0.843, 0.784);
    const lightBackground = rgb(0.957, 0.973, 0.969);
    const darkText = rgb(0.09, 0.231, 0.239);
    const mutedText = rgb(0.40, 0.49, 0.49);
    const borderColor = rgb(0.85, 0.91, 0.90);
    const white = rgb(1, 1, 1);

    // White page background
    cover.drawRectangle({
      x: 0,
      y: 0,
      width: coverWidth,
      height: coverHeight,
      color: white,
    });

    // Header panel
    cover.drawRectangle({
      x: 0,
      y: coverHeight - 220,
      width: coverWidth,
      height: 220,
      color: deepTeal,
    });

    // Mint accent line
    cover.drawRectangle({
      x: 0,
      y: coverHeight - 225,
      width: coverWidth,
      height: 5,
      color: mint,
    });

    // Brand name
    const brandText = "MEIPORUL";
    const brandSize = 29;
    const brandWidth = boldFont.widthOfTextAtSize(
      brandText,
      brandSize
    );

    cover.drawText(brandText, {
      x: (coverWidth - brandWidth) / 2,
      y: coverHeight - 82,
      size: brandSize,
      font: boldFont,
      color: white,
    });

    // Library name
    const libraryText = "DIGITAL LIBRARY";
    const librarySize = 10;
    const libraryWidth = boldFont.widthOfTextAtSize(
      libraryText,
      librarySize
    );

    cover.drawText(libraryText, {
      x: (coverWidth - libraryWidth) / 2,
      y: coverHeight - 105,
      size: librarySize,
      font: boldFont,
      color: mint,
    });

    // Main cover title
    const mainTitle = "PERSONALISED STUDY MATERIAL";
    const mainTitleSize = 16;
    const mainTitleWidth = boldFont.widthOfTextAtSize(
      mainTitle,
      mainTitleSize
    );

    cover.drawText(mainTitle, {
      x: (coverWidth - mainTitleWidth) / 2,
      y: coverHeight - 160,
      size: mainTitleSize,
      font: boldFont,
      color: white,
    });

    const subtitle = "Prepared exclusively for the registered student";
    const subtitleSize = 9;
    const subtitleWidth = regularFont.widthOfTextAtSize(
      subtitle,
      subtitleSize
    );

    cover.drawText(subtitle, {
      x: (coverWidth - subtitleWidth) / 2,
      y: coverHeight - 184,
      size: subtitleSize,
      font: regularFont,
      color: rgb(0.84, 0.93, 0.91),
    });

    // Student details card
    const cardX = 48;
    const cardY = 405;
    const cardWidth = coverWidth - 96;
    const cardHeight = 180;

    cover.drawRectangle({
      x: cardX,
      y: cardY,
      width: cardWidth,
      height: cardHeight,
      color: lightBackground,
      borderColor,
      borderWidth: 1,
    });

    cover.drawRectangle({
      x: cardX,
      y: cardY,
      width: 5,
      height: cardHeight,
      color: teal,
    });

    cover.drawText("PERSONALISED FOR", {
      x: cardX + 28,
      y: cardY + 143,
      size: 10,
      font: boldFont,
      color: teal,
    });

    // Student name
    let nameSize = 22;

    while (
      boldFont.widthOfTextAtSize(studentName, nameSize) >
        cardWidth - 56 &&
      nameSize > 13
    ) {
      nameSize -= 1;
    }

    cover.drawText(studentName, {
      x: cardX + 28,
      y: cardY + 105,
      size: nameSize,
      font: boldFont,
      color: deepTeal,
    });

    // Student phone
    cover.drawText(`Mobile: ${studentPhone}`, {
      x: cardX + 28,
      y: cardY + 66,
      size: 11,
      font: regularFont,
      color: darkText,
    });

    // Meiporul student ID
    cover.drawText(`Meiporul ID: ${studentCode}`, {
      x: cardX + 28,
      y: cardY + 40,
      size: 11,
      font: boldFont,
      color: darkText,
    });

    // Resource label
    cover.drawText("RESOURCE", {
      x: cardX + 28,
      y: cardY + 14,
      size: 8,
      font: boldFont,
      color: mutedText,
    });

    // Resource title
    drawWrappedText(
      cover,
      product.title.replace(/[^\x20-\xFF]/g, "?"),
      cardX + 28,
      cardY - 22,
      cardWidth - 56,
      regularFont,
      10,
      14,
      darkText
    );

    // Important notice panel
    const noticeX = 48;
    const noticeY = 165;
    const noticeWidth = coverWidth - 96;
    const noticeHeight = 155;

    cover.drawRectangle({
      x: noticeX,
      y: noticeY,
      width: noticeWidth,
      height: noticeHeight,
      color: white,
      borderColor,
      borderWidth: 1,
    });

    cover.drawRectangle({
      x: noticeX,
      y: noticeY + noticeHeight - 4,
      width: noticeWidth,
      height: 4,
      color: teal,
    });

    cover.drawText("IMPORTANT - PERSONAL USE ONLY", {
      x: noticeX + 22,
      y: noticeY + noticeHeight - 32,
      size: 11,
      font: boldFont,
      color: deepTeal,
    });

    let noticeYText = noticeY + noticeHeight - 57;

    noticeYText = drawWrappedText(
      cover,
      "This PDF has been personalised and is intended for the individual study use of the registered student.",
      noticeX + 22,
      noticeYText,
      noticeWidth - 44,
      regularFont,
      9,
      14,
      darkText
    );

    noticeYText -= 8;

    drawWrappedText(
      cover,
      "Sharing, uploading, reproducing, selling or distributing this personalised copy without authorisation is prohibited. Unauthorised distribution may result in suspension of access and/or legal action where applicable.",
      noticeX + 22,
      noticeYText,
      noticeWidth - 44,
      regularFont,
      9,
      14,
      darkText
    );

    // Cover footer branding
    const footerBrand =
      "MEIPORUL  |  Learn the concepts. Understand the science.";

    const footerBrandSize = 8;
    const footerBrandWidth = regularFont.widthOfTextAtSize(
      footerBrand,
      footerBrandSize
    );

    cover.drawText(footerBrand, {
      x: (coverWidth - footerBrandWidth) / 2,
      y: 72,
      size: footerBrandSize,
      font: regularFont,
      color: mutedText,
    });

    // 13. APPLY EXISTING WATERMARKS TO ORIGINAL PDF PAGES
    const footerText =
      `Personalised for ${studentName} | ${studentPhone} | ${studentCode}`;

    const topText =
      `MEIPORUL | ${studentPhone} | ${studentCode}`;

    const diagonalText =
      `Dr. ${studentName} | ${studentPhone} | ${studentCode}`;

    originalPages.forEach((page, index) => {
      const { width, height } = page.getSize();

      // A. CENTRED DIAGONAL MIDDLE IDENTIFICATION
      // 14 pt font, 5% opacity
      const diagonalSize = 14;

      const diagonalTextWidth =
        boldFont.widthOfTextAtSize(diagonalText, diagonalSize);

      const diagonalX =
        (width - diagonalTextWidth) / 2;

      const diagonalY =
        index % 2 === 0
          ? height * 0.43
          : height * 0.40;

      page.drawText(diagonalText, {
        x: diagonalX,
        y: diagonalY,
        size: diagonalSize,
        font: boldFont,
        color: rgb(0.32, 0.52, 0.49),
        opacity: 0.05,
        rotate: degrees(35),
      });

      // B. TOP IDENTIFICATION
      // 9 pt font, 50% opacity
      const topPreferredSize = 9;

      const topWidthAtUnitSize =
        boldFont.widthOfTextAtSize(topText, 1);

      const topSize = Math.min(
        topPreferredSize,
        (width - 36) / Math.max(topWidthAtUnitSize, 1)
      );

      const actualTopWidth = boldFont.widthOfTextAtSize(
        topText,
        topSize
      );

      page.drawText(topText, {
        x: Math.max(12, (width - actualTopWidth) / 2),
        y: height - 23,
        size: topSize,
        font: boldFont,
        color: rgb(0.03, 0.48, 0.49),
        opacity: 0.50,
      });

      // C. FOOTER IDENTIFICATION
      // 9 pt font, 50% opacity
      const footerPreferredSize = 9;

      const footerWidthAtUnitSize =
        boldFont.widthOfTextAtSize(footerText, 1);

      const footerSize = Math.min(
        footerPreferredSize,
        (width - 36) / Math.max(footerWidthAtUnitSize, 1)
      );

      const actualFooterWidth =
        boldFont.widthOfTextAtSize(footerText, footerSize);

      page.drawText(footerText, {
        x: Math.max(12, (width - actualFooterWidth) / 2),
        y: 19,
        size: footerSize,
        font: boldFont,
        color: rgb(0.03, 0.43, 0.44),
        opacity: 0.50,
      });
    });

    // 14. Generate personalised PDF
    const personalisedBytes = await pdf.save();

    // 15. Save separate student copy
    const safeName = studentCode.replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    );

    const storagePath =
      `${user.id}/${product.id}/${Date.now()}-${safeName}.pdf`;

    const { error: uploadError } = await admin.storage
      .from("personalised-pdfs")
      .upload(
        storagePath,
        Buffer.from(personalisedBytes),
        {
          contentType: "application/pdf",
          upsert: false,
        }
      );

    if (uploadError) {
      console.error(
        "PERSONALISED PDF UPLOAD ERROR:",
        uploadError
      );

      return NextResponse.json(
        { error: "Could not save your personalised PDF." },
        { status: 500 }
      );
    }

    // 16. Return personalised PDF
    return new Response(Buffer.from(personalisedBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          'attachment; filename="Meiporul-Personalised-Notes.pdf"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("PDF PERSONALISATION ERROR:", error);

    return NextResponse.json(
      {
        error: "An unexpected error occurred while preparing your PDF.",
      },
      { status: 500 }
    );
  }
}
