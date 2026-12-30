"use client";

import { useEffect, useState, type FormEvent } from "react";
import { realEstateApi } from "@/lib/api";
import { showToast } from "@/lib/feedback";

type Location = { id: string; name: string; projectId?: string };
type Flat = {
  id: string; projectId: string; unitNo: string; type: string; price: number;
  size?: number; sizeUnit?: string; floor?: string; facing?: string; description?: string;
  block?: Location; road?: Location;
};

export default function FlatInfoEditor({ flat, onCancel, onSaved }: {
  flat: Flat; onCancel: () => void; onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [locations, setLocations] = useState<{ block: Location[]; road: Location[] }>();
  const [locationError, setLocationError] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([realEstateApi.getBlocks(), realEstateApi.getRoads()]).then(([blocks, roads]) => {
      const inProject = (item: Location) => item.projectId === flat.projectId;
      if (active) setLocations({ block: blocks.data.data.filter(inProject), road: roads.data.data.filter(inProject) });
    }).catch(() => { if (active) setLocationError(true); });
    return () => { active = false; };
  }, [flat.projectId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const changes: Record<string, string> = {};
    for (const [name, value] of form.entries()) {
      const original = name === "blockId" ? flat.block?.id : name === "roadId" ? flat.road?.id : flat[name as keyof Flat];
      if (String(value).trim() !== String(original ?? "")) changes[name] = String(value).trim();
    }
    if (!Object.keys(changes).length) { onCancel(); return; }
    setSaving(true);
    setError("");
    try {
      await realEstateApi.updateUnit(flat.id, changes);
      showToast("Flat info updated", "success");
      onSaved();
    } catch (err) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error || "Could not save flat info");
    } finally { setSaving(false); }
  }

  const field = "mt-1 block w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm";
  return <form onSubmit={save}>
    <fieldset disabled={saving} className="grid grid-cols-2 gap-3">
      <label>Unit number<input autoFocus required pattern=".*\S.*" name="unitNo" defaultValue={flat.unitNo} className={field} /></label>
      <label>Type<select name="type" defaultValue={flat.type} className={field}>
        {Array.from(new Set([flat.type, "FLAT", "LAND", "SHOP", "OFFICE"])).map(type => <option key={type}>{type}</option>)}
      </select></label>
      <label>Size<input name="size" type="number" min="0" step="any" defaultValue={flat.size ?? ""} className={field} /></label>
      <label>Size unit<input name="sizeUnit" defaultValue={flat.sizeUnit ?? ""} className={field} /></label>
      <label>Floor<input name="floor" defaultValue={flat.floor ?? ""} className={field} /></label>
      <label>Facing<input name="facing" defaultValue={flat.facing ?? ""} className={field} /></label>
      {(["block", "road"] as const).map(key => <label key={key} className="capitalize">{key}
        <select key={locations ? "loaded" : "loading"} disabled={!locations} name={key + "Id"} defaultValue={flat[key]?.id ?? ""} className={field}>
          <option value="">None</option>
          {(locations?.[key] ?? (flat[key] ? [flat[key]] : [])).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>)}
      {locationError && <p className="col-span-2 text-xs text-amber-700">Could not load block and road choices.</p>}
      <label className="col-span-2">List price (BDT)<input required name="price" type="number" min="0" step="any" defaultValue={flat.price} className={field} /></label>
      <label className="col-span-2">Description<textarea name="description" defaultValue={flat.description ?? ""} className={field} /></label>
      {error && <p role="alert" className="col-span-2 text-red-700">{error}</p>}
      <div className="col-span-2 flex gap-3">
        <button className="rounded-lg bg-brand-action px-3 py-2 font-semibold text-white">{saving ? "Saving…" : "Save changes"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </fieldset>
  </form>;
}
