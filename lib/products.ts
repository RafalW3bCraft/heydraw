import type { Campaign } from "./proof";

export type Product = {
  brand: string;
  specs: string;
  original: string;
  retail: string;
  currency: string;
  images: string[];
  titleHi: string;
  descriptionHi: string;
  specsHi: string;
};
const samples = [
  [
    "Studio headphones",
    "audio",
    "5999",
    "4499",
    "Wireless · Over-ear cushions · Adjustable headband",
    "स्टूडियो हेडफ़ोन",
    "मुलायम कुशन वाले वायरलेस हेडफ़ोन का अभ्यास ड्रॉ।",
    "वायरलेस · कान ढकने वाले कुशन · समायोज्य हेडबैंड",
  ],
  [
    "Pocket camera",
    "camera",
    "8499",
    "6999",
    "Instant film · Built-in flash · Wrist strap",
    "पॉकेट कैमरा",
    "छोटे इंस्टेंट कैमरे का अभ्यास ड्रॉ।",
    "इंस्टेंट फ़िल्म · फ़्लैश · कलाई का स्ट्रैप",
  ],
  [
    "Weekend pack",
    "pack",
    "2499",
    "1899",
    "Canvas · Zip pocket · Padded straps",
    "वीकेंड बैग",
    "छोटी यात्राओं के लिए हल्का बैग।",
    "कैनवास · ज़िप वाली जेब · गद्देदार पट्टियाँ",
  ],
  [
    "Desk lamp",
    "lamp",
    "1799",
    "1299",
    "Adjustable arm · Warm light · Round base",
    "डेस्क लैंप",
    "पढ़ने के लिए गर्म रोशनी वाला लैंप।",
    "समायोज्य भुजा · गर्म रोशनी · गोल आधार",
  ],
];
export function productOf(d: Campaign): Product | undefined {
  if (d.product) return JSON.parse(d.product);
  // Older preview terms and proofs stay byte-for-byte unchanged.
  const sample = d.example && samples.find((s) => s[0] === d.title);
  if (!sample) return;
  const [, id, original, retail, specs, titleHi, descriptionHi, specsHi] =
    sample;
  return {
    brand: "Heydraw Studio",
    currency: "INR",
    images: ["/catalog/" + id + ".webp", "/catalog/" + id + "-detail.webp"],
    original,
    retail,
    specs,
    titleHi,
    descriptionHi,
    specsHi,
  };
}
