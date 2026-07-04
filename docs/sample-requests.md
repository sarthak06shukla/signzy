# Sample Requests And Responses

## PAN Verification

Request:

```json
{
  "pan": "ABCDE1234F",
  "consent": true
}
```

Response excerpt:

```json
{
  "success": true,
  "data": {
    "pan": "ABCDE1234F",
    "verified": true,
    "name": "Aarav Sharma",
    "category": "INDIVIDUAL",
    "confidence": 0.97,
    "vendor": {
      "name": "VendorA",
      "status": "VALID"
    }
  }
}
```

## Aadhaar With GST Enrichment

Request:

```json
{
  "aadhaar": "234567890123",
  "consent": true
}
```

Response excerpt:

```json
{
  "success": true,
  "data": {
    "identityVerified": true,
    "aadhaarLast4": "0123",
    "name": "Kavya Menon",
    "gst": {
      "fetched": true,
      "status": "FOUND",
      "gstin": "29ABCDE1234F1Z5",
      "registrationStatus": "ACTIVE"
    }
  }
}
```

## Document Intelligence

Request:

```json
{
  "documentId": "doc-ok-001",
  "documentType": "PAN",
  "documentImageBase64": "ZmFrZS1pbWFnZQ==",
  "selfieId": "selfie-001"
}
```

Response excerpt:

```json
{
  "success": true,
  "data": {
    "documentId": "doc-ok-001",
    "approved": true,
    "riskBand": "LOW",
    "ocr": {
      "status": "EXTRACTED",
      "confidence": 0.91
    },
    "fraud": {
      "riskScore": 0.18
    },
    "face": {
      "match": true,
      "confidence": 0.93
    }
  }
}
```
