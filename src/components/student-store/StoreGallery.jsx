"use client";

import { useState } from "react";
import OptimizedImage from "@/components/OptimizedImage";
import { mediaVariantUrl } from "@/lib/supabase/client-image-variants";

export default function StoreGallery({ photos = [], fallbackAlt }) {
  const [selected, setSelected] = useState(0);
  const images = photos.length ? photos : [{ src: "/student-store-tools.webp", alt: fallbackAlt }];
  const current = images[selected] || images[0];

  return (
    <div>
      <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#271b15]">
        <OptimizedImage src={current.src} alt={current.alt || fallbackAlt} fill sizes="(max-width: 768px) 100vw, 50vw" priority className="object-cover" />
      </div>
      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2 mt-3" aria-label="Product images">
          {images.map((photo, index) => (
            <button key={`${photo.src}-${index}`} type="button" onClick={() => setSelected(index)} aria-label={`Show image ${index + 1}: ${photo.alt}`} aria-pressed={selected === index} className={`relative aspect-square rounded-lg overflow-hidden border-2 ${selected === index ? "border-[#f0a36c]" : "border-transparent"}`}>
              <OptimizedImage src={mediaVariantUrl(photo.src)} alt="" fill sizes="80px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
