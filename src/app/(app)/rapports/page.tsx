"use client";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { FileText, Download, Table, AlertTriangle, DoorOpen } from "lucide-react";
import { exportPaiementsExcel } from "@/lib/pdf";
import { labelMoisConcerne, MODES_PAIEMENT, STATUTS_PAIEMENT } from "@/lib/format";

interface Immeuble { id: string; nom: string }

export default function RapportsPage() {
  const [mois, setMois] = useState(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`
  );
  const [loading, setLoading] = useState<string | null>(null);
  const [immeubles, setImmeubles] = useState<Immeuble[]>([]);
  const [immeubleId, setImmeubleId] = useState("");

  useEffect(() => {
    fetch("/api/immeubles").then((r) => r.json()).then((d) => { if (Array.isArray(d)) setImmeubles(d); });
  }, []);

  const immeubleLabel = immeubleId ? (immeubles.find(i => i.id === immeubleId)?.nom ?? "") : "Tous les immeubles";

  async function exportPaiements() {
    setLoading("paiements");
    const qs = new URLSearchParams({ mois });
    if (immeubleId) qs.set("immeubleId", immeubleId);
    const res = await fetch(`/api/paiements?${qs}`);
    const paiements = await res.json();
    if (!Array.isArray(paiements)) { setLoading(null); return; }
    const { utils, writeFile } = await import("xlsx");
    const rows = paiements.map((p: {
      locataire: { nom: string };
      logement: { nom?: string; numero: string; immeuble?: { nom: string } | null };
      moisConcerne: string; montant: number; montantDu: number;
      modePaiement: string; statut: string; datePaiement: string;
      agent: { name: string }; receiptNumber?: string;
    }) => ({
      "N° Reçu": p.receiptNumber ?? "",
      "Locataire": p.locataire.nom,
      "Propriété": p.logement.immeuble?.nom ?? p.logement.nom ?? "",
      "Logement": p.logement.numero,
      "Mois": labelMoisConcerne(p.moisConcerne),
      "Montant payé": p.montant,
      "Montant dû": p.montantDu,
      "Solde": Math.max(0, p.montantDu - p.montant),
      "Mode": MODES_PAIEMENT[p.modePaiement] ?? p.modePaiement,
      "Statut": STATUTS_PAIEMENT[p.statut] ?? p.statut,
      "Date": new Date(p.datePaiement).toLocaleDateString("fr-FR"),
      "Agent": p.agent.name,
    }));
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Paiements");
    const suffix = immeubleId ? `_${immeubleLabel.replace(/\s+/g, "_")}` : "";
    writeFile(wb, `paiements_vgi_${mois}${suffix}.xlsx`);
    setLoading(null);
  }

  async function exportLocataires() {
    setLoading("locataires");
    const qs = new URLSearchParams({ statut: "ACTIF" });
    if (immeubleId) qs.set("immeubleId", immeubleId);
    const res = await fetch(`/api/locataires?${qs}`);
    const locataires = await res.json();
    if (!Array.isArray(locataires)) { setLoading(null); return; }
    const { utils, writeFile } = await import("xlsx");
    const rows = locataires.map((l: {
      nom: string; telephone: string; email?: string;
      logement: { nom?: string; numero: string; immeuble?: { nom: string } | null };
      loyer: number; caution: number; dateEntree: string; statut: string;
    }) => ({
      "Nom": l.nom,
      "Téléphone": l.telephone,
      "Email": l.email ?? "",
      "Propriété": l.logement.immeuble?.nom ?? l.logement.nom ?? "",
      "Logement": l.logement.numero,
      "Loyer": l.loyer,
      "Caution": l.caution,
      "Date d'entrée": new Date(l.dateEntree).toLocaleDateString("fr-FR"),
      "Statut": l.statut,
    }));
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Locataires actifs");
    const suffix = immeubleId ? `_${immeubleLabel.replace(/\s+/g, "_")}` : "";
    writeFile(wb, `locataires_vgi${suffix}.xlsx`);
    setLoading(null);
  }

  async function exportRetards() {
    setLoading("retards");
    const res = await fetch("/api/retards");
    const data = await res.json();
    if (!Array.isArray(data)) { setLoading(null); return; }
    const liste = immeubleId
      ? data.filter((r: { logement?: { immeuble?: { id: string } | null } }) => r.logement?.immeuble?.id === immeubleId)
      : data;
    const { utils, writeFile } = await import("xlsx");
    const rows = liste.map((l: {
      nom: string; telephone: string;
      logement: { nom?: string; numero: string; immeuble?: { nom: string } | null };
      loyer: number; dernierPaiement?: string; moisRetard?: number;
    }) => ({
      "Locataire": l.nom,
      "Téléphone": l.telephone,
      "Propriété": l.logement.immeuble?.nom ?? l.logement.nom ?? "",
      "Logement": l.logement.numero,
      "Loyer dû": l.loyer,
      "Mois de retard": l.moisRetard ?? "",
      "Dernier paiement": l.dernierPaiement ? new Date(l.dernierPaiement).toLocaleDateString("fr-FR") : "Aucun",
    }));
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Retards");
    const suffix = immeubleId ? `_${immeubleLabel.replace(/\s+/g, "_")}` : "";
    writeFile(wb, `retards_vgi_${mois}${suffix}.xlsx`);
    setLoading(null);
  }

  async function exportLogementsLibres() {
    setLoading("libres");
    const qs = new URLSearchParams();
    if (immeubleId) qs.set("immeubleId", immeubleId);
    const res = await fetch(`/api/logements?${qs}`);
    const logements = await res.json();
    if (!Array.isArray(logements)) { setLoading(null); return; }
    const libres = logements.filter((l: { statut: string }) => l.statut === "LIBRE");
    const { utils, writeFile } = await import("xlsx");
    const rows = libres.map((l: {
      nom?: string; numero: string; type: string; etage?: string; adresse?: string;
      loyer: number; caution: number;
      immeuble?: { nom: string } | null;
    }) => ({
      "Propriété": l.immeuble?.nom ?? l.nom ?? "Bien isolé",
      "Logement": l.numero,
      "Type": l.type,
      "Étage": l.etage ?? "",
      "Adresse": l.adresse ?? "",
      "Loyer": l.loyer,
      "Caution": l.caution,
    }));
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Logements libres");
    const suffix = immeubleId ? `_${immeubleLabel.replace(/\s+/g, "_")}` : "";
    writeFile(wb, `logements_libres_vgi${suffix}.xlsx`);
    setLoading(null);
  }

  const rapports = [
    {
      id: "paiements",
      titre: "Rapport des paiements",
      description: `Paiements de ${labelMoisConcerne(mois)}${immeubleId ? ` — ${immeubleLabel}` : ""}`,
      icon: Table,
      action: exportPaiements,
    },
    {
      id: "locataires",
      titre: "Liste des locataires actifs",
      description: `Locataires actifs${immeubleId ? ` — ${immeubleLabel}` : ""}`,
      icon: FileText,
      action: exportLocataires,
    },
    {
      id: "retards",
      titre: "Paiements en retard",
      description: `Locataires en retard de paiement${immeubleId ? ` — ${immeubleLabel}` : ""}`,
      icon: AlertTriangle,
      action: exportRetards,
    },
    {
      id: "libres",
      titre: "Logements libres",
      description: `Logements disponibles${immeubleId ? ` — ${immeubleLabel}` : ""}`,
      icon: DoorOpen,
      action: exportLogementsLibres,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Rapports</h1>
        <p className="text-gray-500 text-sm">Générez et exportez vos rapports par immeuble</p>
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="space-y-1">
              <Label>Mois de référence</Label>
              <Input type="month" value={mois} onChange={(e) => setMois(e.target.value)} className="w-44" />
            </div>
            <div className="space-y-1 min-w-56">
              <Label>Immeuble / Résidence</Label>
              <Select value={immeubleId} onValueChange={(v) => setImmeubleId(v ?? "")}>
                <SelectTrigger>
                  <span className={immeubleId ? "" : "text-gray-400"}>
                    {immeubleId ? immeubleLabel : "Tous les immeubles"}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Tous les immeubles</SelectItem>
                  {immeubles.map((i) => <SelectItem key={i.id} value={i.id}>{i.nom}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rapports.map((r) => (
          <Card key={r.id} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <r.icon className="w-5 h-5 text-green-600" />
                <CardTitle className="text-base">{r.titre}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-gray-500">{r.description}</p>
              <div className="flex items-center justify-between">
                <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">Excel</span>
                <Button
                  size="sm"
                  className="bg-green-700 hover:bg-green-800"
                  onClick={r.action}
                  disabled={loading === r.id}
                >
                  <Download className="w-3 h-3 mr-1" />
                  {loading === r.id ? "Export..." : "Télécharger"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
