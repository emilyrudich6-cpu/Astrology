"use client";
import { useState } from "react";
import BirthForm from "./BirthForm";
import { ONE_TIME } from "@/lib/config";

export default function BuyCompatibility({ price }: { price: string }) {
  const [open, setOpen] = useState(false);
  const label = `${ONE_TIME.synastry.cta} · ${price}`;
  if (!open) return <button className="btn hot-pink" onClick={() => setOpen(true)}>{label}</button>;
  // Their birth details first; then "What's the connection?" sends the request
  return <BirthForm endpoint="/api/buy" extra={{ product: "synastry" }} askConnection theirs nameLabel="Their name" submitLabel={label} />;
}
