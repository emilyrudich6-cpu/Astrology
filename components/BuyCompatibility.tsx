"use client";
import { useState } from "react";
import BirthForm from "./BirthForm";

export default function BuyCompatibility({ price }: { price: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>Get the full tea · {price}</button>;
  // The synastry type comes first, then their birth details
  return <BirthForm endpoint="/api/buy" extra={{ product: "synastry" }} askWho whoHeading="What type of synastry?" theirs nameLabel="Their name" submitLabel={`Get the full tea · ${price}`} />;
}
