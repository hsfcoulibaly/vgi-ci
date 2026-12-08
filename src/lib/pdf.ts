import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatMontant, labelMoisConcerne, MODES_PAIEMENT, STATUTS_PAIEMENT } from "./format";

export interface PaiementPDF {
  id: string;
  receiptNumber?: string;
  moisConcerne: string;
  montant: number;
  montantDu: number;
  datePaiement: string;
  modePaiement: string;
  statut: string;
  reference?: string;
  locataire: { nom: string };
  logement: { nom?: string; numero: string; immeuble?: { nom: string } | null };
  agent: { name: string };
}

function drawRecuSection(doc: jsPDF, p: PaiementPDF, startY: number, label: string) {
  const W = 210;
  const headerH = 28;

  // Header band
  doc.setFillColor(27, 94, 32);
  doc.rect(0, startY, W, headerH, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("VGI", 15, startY + 11);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Valoris Gestion Immobilière — Côte d'Ivoire", 15, startY + 18);
  doc.text("Reçu de paiement", 15, startY + 24);

  // Receipt number & exemplaire label
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  const receiptNo = p.receiptNumber ?? `VGI-REC-${p.id.slice(-8).toUpperCase()}`;
  doc.text(`N° ${receiptNo}`, W - 15, startY + 11, { align: "right" });
  doc.setFontSize(7);
  doc.setFont("helvetica", "italic");
  doc.text(label, W - 15, startY + 18, { align: "right" });

  doc.setTextColor(50, 50, 50);

  // Date
  const y0 = startY + headerH + 7;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(`Date : ${new Date(p.datePaiement).toLocaleDateString("fr-FR")}`, 15, y0);

  // Tenant info
  const y1 = y0 + 8;
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Informations du locataire", 15, y1);
  doc.setDrawColor(200, 200, 200);
  doc.line(15, y1 + 1.5, W - 15, y1 + 1.5);

  const immeubleName = p.logement.immeuble?.nom ?? p.logement.nom ?? "—";
  const info = [
    ["Locataire", p.locataire.nom],
    ["Propriété", immeubleName],
    ["Logement", p.logement.numero],
    ["Mois concerné", labelMoisConcerne(p.moisConcerne)],
  ];

  autoTable(doc, {
    startY: y1 + 3,
    head: [],
    body: info,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 45, textColor: [80, 80, 80] } },
    margin: { left: 15 },
  });

  const afterInfo = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Payment details
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Détails du paiement", 15, afterInfo);
  doc.line(15, afterInfo + 1.5, W - 15, afterInfo + 1.5);

  const paiInfo: string[][] = [
    ["Montant payé", formatMontant(p.montant)],
    ["Montant dû", formatMontant(p.montantDu)],
    ["Solde restant", formatMontant(Math.max(0, p.montantDu - p.montant))],
    ["Mode de paiement", MODES_PAIEMENT[p.modePaiement] ?? p.modePaiement],
    ["Statut", STATUTS_PAIEMENT[p.statut] ?? p.statut],
    ...(p.reference ? [["Référence", p.reference]] : []),
    ["Agent", p.agent.name],
  ];

  autoTable(doc, {
    startY: afterInfo + 3,
    head: [],
    body: paiInfo,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 45, textColor: [80, 80, 80] } },
    margin: { left: 15 },
  });

  const afterPai = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Highlight box
  doc.setFillColor(232, 245, 233);
  doc.rect(15, afterPai, W - 30, 14, "F");
  doc.setTextColor(27, 94, 32);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(`MONTANT PAYÉ : ${formatMontant(p.montant)}`, 105, afterPai + 9, { align: "center" });

  doc.setTextColor(50, 50, 50);
}

export function generateRecuPDF(p: PaiementPDF) {
  const doc = new jsPDF();

  // Top half — client copy
  drawRecuSection(doc, p, 0, "Exemplaire client");

  // Cut line separator at mid-page
  const midY = 148;
  doc.setDrawColor(150, 150, 150);
  doc.setLineDashPattern([3, 3], 0);
  doc.line(10, midY, 200, midY);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(7);
  doc.setTextColor(180, 180, 180);
  doc.setFont("helvetica", "italic");
  doc.text("✂", 5, midY + 1);

  // Bottom half — agency copy
  drawRecuSection(doc, p, midY + 3, "Exemplaire agence");

  // Footer on bottom copy
  doc.setTextColor(150, 150, 150);
  doc.setFontSize(7);
  doc.setFont("helvetica", "italic");
  doc.text("Reçu généré électroniquement — Valoris Gestion Immobilière", 105, 293, { align: "center" });

  const receiptNo = p.receiptNumber ?? p.id.slice(-8).toUpperCase();
  doc.save(`recu_${p.locataire.nom.replace(/\s+/g, "_")}_${receiptNo}.pdf`);
}

export function exportPaiementsExcel(paiements: PaiementPDF[]) {
  // Dynamic import to avoid SSR issues
  import("xlsx").then(({ utils, writeFile }) => {
    const rows = paiements.map((p) => ({
      "Locataire": p.locataire.nom,
      "Immeuble": p.logement.immeuble?.nom ?? p.logement.nom ?? "",
      "Logement": p.logement.numero,
      "Mois": p.moisConcerne,
      "Montant payé": p.montant,
      "Montant dû": p.montantDu,
      "Mode": MODES_PAIEMENT[p.modePaiement],
      "Statut": STATUTS_PAIEMENT[p.statut],
      "Date": new Date(p.datePaiement).toLocaleDateString("fr-FR"),
      "Agent": p.agent.name,
    }));
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Paiements");
    writeFile(wb, "paiements_vgi.xlsx");
  });
}
