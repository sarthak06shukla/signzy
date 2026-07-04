const { randomUUID } = require("node:crypto");
const { sendJson } = require("./http-utils");

function isValidPan(pan) {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(pan || ""));
}

function isValidAadhaar(aadhaar) {
  return /^[2-9][0-9]{11}$/.test(String(aadhaar || ""));
}

function vendorTransaction(prefix) {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

function handleMockVendor(req, res, pathname, body) {
  if (req.method !== "POST") {
    return sendJson(res, 405, {
      success: false,
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Mock vendors accept POST only"
      }
    });
  }

  if (pathname === "/mock/vendor-a/pan") {
    const valid = isValidPan(body.pan);
    return sendJson(res, 200, {
      vendor: "VendorA",
      transactionId: vendorTransaction("pan"),
      status: valid ? "VALID" : "INVALID",
      pan: String(body.pan || "").toUpperCase(),
      name: valid ? "Aarav Sharma" : null,
      category: valid ? "INDIVIDUAL" : null,
      dobMatch: valid,
      score: valid ? 0.97 : 0.14,
      checkedAt: new Date().toISOString()
    });
  }

  if (pathname === "/mock/vendor-a/aadhaar") {
    const valid = isValidAadhaar(body.aadhaar);
    return sendJson(res, 200, {
      vendor: "VendorA",
      transactionId: vendorTransaction("aadhaar"),
      status: valid ? "SUCCESS" : "FAILED",
      aadhaarLast4: valid ? String(body.aadhaar).slice(-4) : null,
      name: valid ? "Kavya Menon" : null,
      address: valid ? "Bengaluru, Karnataka" : null,
      mobileLinked: valid,
      score: valid ? 0.94 : 0.22,
      checkedAt: new Date().toISOString()
    });
  }

  if (pathname === "/mock/vendor-b/gst") {
    const success = Boolean(body.name) && String(body.aadhaarLast4 || "").length === 4;
    return sendJson(res, 200, {
      vendor: "VendorB",
      transactionId: vendorTransaction("gst"),
      status: success ? "FOUND" : "NOT_FOUND",
      gstin: success ? "29ABCDE1234F1Z5" : null,
      legalName: success ? body.name : null,
      registrationStatus: success ? "ACTIVE" : "INACTIVE",
      filingStatus: success ? "REGULAR" : "UNKNOWN",
      checkedAt: new Date().toISOString()
    });
  }

  if (pathname === "/mock/ocr/extract") {
    const documentId = body.documentId || `doc_${randomUUID().slice(0, 8)}`;
    return sendJson(res, 200, {
      vendor: "OCRPlus",
      transactionId: vendorTransaction("ocr"),
      status: "EXTRACTED",
      documentId,
      documentType: body.documentType || "PAN",
      confidence: 0.91,
      faceId: `face_${documentId}`,
      extractedFields: {
        name: "Nisha Rao",
        pan: "ABCDE1234F",
        dob: "1993-08-21"
      },
      checkedAt: new Date().toISOString()
    });
  }

  if (pathname === "/mock/fraud/analyze") {
    const documentId = body.documentId || "unknown";
    return sendJson(res, 200, {
      vendor: "FraudNet",
      transactionId: vendorTransaction("fraud"),
      status: "COMPLETED",
      documentId,
      riskScore: String(documentId).includes("risk") ? 0.72 : 0.18,
      signals: String(documentId).includes("risk")
        ? ["template_tampering", "metadata_mismatch"]
        : ["metadata_clean", "font_consistent"],
      checkedAt: new Date().toISOString()
    });
  }

  if (pathname === "/mock/face/match") {
    return sendJson(res, 200, {
      vendor: "FaceMatch",
      transactionId: vendorTransaction("face"),
      status: "MATCHED",
      match: true,
      confidence: 0.93,
      faceId: body.faceId,
      selfieId: body.selfieId,
      checkedAt: new Date().toISOString()
    });
  }

  return sendJson(res, 404, {
    success: false,
    error: {
      code: "MOCK_VENDOR_NOT_FOUND",
      message: `No mock vendor route exists for ${pathname}`
    }
  });
}

module.exports = {
  handleMockVendor
};
