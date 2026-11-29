"use client";
import { useState } from "react";
import BirthForm from "./BirthForm";
import { ONE_TIME } from "@/lib/config";

export default function BuyCompatibility({ price }: { price: string }) {
  const [open, setOpen] = useState(false);
  const label = `${ONE_TIME.synastry.cta} · ${price}`;
  if (!open) return <button className="btn hot-pink" onClick={() => setOpen(true)}>{label}</button>;
  // The synastry type comes first, then their birth details
  return <BirthForm endpoint="/api/buy" extra={{ product: "synastry" }} askWho whoHeading="What type of synastry?" theirs nameLabel="Their name" submitLabel={label} />;
}
