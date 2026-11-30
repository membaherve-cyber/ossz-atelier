// OSSZ ATELIER — bilingual entries for the unified order creation wizard
// (customer + order + garment pieces + staff assignment in one workflow).

import type { DictEntries } from "../core";

const entries: DictEntries = {
  // --- Page header ----------------------------------------------------------
  "oc.title": { en: "New Order", fr: "Nouvelle commande" },
  "oc.subtitle": {
    en: "Register the customer, the order and its garment pieces in one workflow.",
    fr: "Enregistrez le client, la commande et ses pièces de vêtement en un seul flux.",
  },
  "oc.back": { en: "Back to orders", fr: "Retour aux commandes" },

  // --- Progress indicator ------------------------------------------------------
  "oc.step.customer": { en: "Customer", fr: "Client" },
  "oc.step.order": { en: "Order", fr: "Commande" },
  "oc.step.pieces": { en: "Pieces", fr: "Pièces" },
  "oc.step.review": { en: "Review", fr: "Vérification" },
  "oc.progressLabel": { en: "Creation progress", fr: "Avancement de la création" },

  // --- Section A: customer -------------------------------------------------------
  "oc.sectionCustomer": { en: "Customer", fr: "Client" },
  "oc.customerModeExisting": { en: "Existing customer", fr: "Client existant" },
  "oc.customerModeNew": { en: "New customer", fr: "Nouveau client" },
  "oc.selectCustomer": { en: "Select customer", fr: "Sélectionner un client" },
  "oc.selectCustomerPlaceholder": { en: "Select a customer…", fr: "Sélectionner un client…" },
  "oc.loadingCustomers": { en: "Loading customers…", fr: "Chargement des clients…" },
  "oc.newCustomerDetails": { en: "New customer details", fr: "Détails du nouveau client" },
  "oc.ncName": { en: "Name", fr: "Nom" },
  "oc.ncPhone": { en: "Phone", fr: "Téléphone" },
  "oc.ncEmail": { en: "Email", fr: "E-mail" },
  "oc.ncAddress": { en: "Address", fr: "Adresse" },
  "oc.ncNotes": { en: "Customer notes", fr: "Notes client" },

  // --- Section B: order information ------------------------------------------------
  "oc.sectionOrder": { en: "Order information", fr: "Informations de la commande" },
  "oc.fieldOrderNumber": { en: "Order number", fr: "Numéro de commande" },
  "oc.numberPlaceholder": { en: "e.g. OSSZ-2026-042", fr: "ex. OSSZ-2026-042" },
  "oc.fieldOrderDate": { en: "Order date", fr: "Date de commande" },
  "oc.fieldDelivery": { en: "Expected delivery", fr: "Livraison prévue" },
  "oc.fieldDescription": { en: "Description", fr: "Description" },
  "oc.descPlaceholder": {
    en: "e.g. Bridal gown with hand embroidery",
    fr: "ex. Robe de mariée avec broderie à la main",
  },
  "oc.fieldCategory": { en: "Garment category", fr: "Catégorie de vêtement" },
  "oc.categoryPlaceholder": { en: "e.g. Suiting, Evening wear", fr: "ex. Costumes, tenues de soirée" },
  "oc.fieldPriority": { en: "Priority", fr: "Priorité" },
  "oc.fieldTotalValue": { en: "Order value (FCFA)", fr: "Valeur de la commande (FCFA)" },
  "oc.totalValuePlaceholder": { en: "e.g. 250000", fr: "ex. 250000" },
  "oc.fieldInstructions": { en: "Production instructions", fr: "Instructions de production" },
  "oc.instructionsPlaceholder": {
    en: "Fabrics, colours, special handling…",
    fr: "Tissus, couleurs, précautions particulières…",
  },
  "oc.fieldNotes": { en: "Notes", fr: "Notes" },
  "oc.notesPlaceholder": { en: "Payment terms, follow-ups…", fr: "Conditions de paiement, relances…" },

  // --- Section C: garment pieces ------------------------------------------------------
  "oc.sectionPieces": { en: "Garment pieces", fr: "Pièces du vêtement" },
  "oc.piecesHint": {
    en: "Each piece becomes a production task. Assign a staff member now or leave it unassigned.",
    fr: "Chaque pièce devient une tâche de production. Affectez un membre du personnel maintenant ou laissez-la non affectée.",
  },
  "oc.addPiece": { en: "Add Another Piece", fr: "Ajouter une autre pièce" },
  "oc.pieceNumber": { en: "Piece {number}", fr: "Pièce {number}" },
  "oc.removePiece": { en: "Remove piece {number}", fr: "Retirer la pièce {number}" },
  "oc.pieceName": { en: "Piece name", fr: "Nom de la pièce" },
  "oc.pieceNamePlaceholder": { en: "e.g. Jacket", fr: "ex. Veste" },
  "oc.pieceCategory": { en: "Category", fr: "Catégorie" },
  "oc.pieceQuantity": { en: "Quantity", fr: "Quantité" },
  "oc.pieceInstructions": { en: "Piece instructions", fr: "Instructions de la pièce" },
  "oc.pieceInstructionsPlaceholder": {
    en: "Specific handling for this piece…",
    fr: "Précautions propres à cette pièce…",
  },
  "oc.pieceDeadline": { en: "Deadline", fr: "Échéance" },
  "oc.pieceDeadlineHint": {
    en: "Falls back to the order delivery date.",
    fr: "Par défaut, la date de livraison de la commande.",
  },
  "oc.piecePriority": { en: "Priority", fr: "Priorité" },
  "oc.pieceStaff": { en: "Assigned staff", fr: "Personnel affecté" },
  "oc.leaveUnassigned": { en: "Leave unassigned", fr: "Laisser non affectée" },
  "oc.pieceSummary": { en: "Piece summary", fr: "Récapitulatif des pièces" },
  "oc.summaryPiece": { en: "Piece", fr: "Pièce" },
  "oc.summaryStaff": { en: "Staff", fr: "Personnel" },
  "oc.summaryQty": { en: "Qty", fr: "Qté" },
  "oc.summaryDeadline": { en: "Deadline", fr: "Échéance" },
  "oc.summaryUnassigned": { en: "Unassigned", fr: "Non affectée" },
  "oc.summaryTotal": { en: "Total pieces: {count}", fr: "Total des pièces : {count}" },
  "oc.activeCount": { en: "{count} active", fr: "{count} en cours" },

  // --- Section D: review ------------------------------------------------------------------
  "oc.sectionReview": { en: "Review and confirm", fr: "Vérification et confirmation" },
  "oc.reviewCustomer": { en: "Customer", fr: "Client" },
  "oc.reviewOrderRef": { en: "Order reference", fr: "Référence de la commande" },
  "oc.reviewDelivery": { en: "Expected delivery", fr: "Livraison prévue" },
  "oc.reviewValue": { en: "Order value", fr: "Valeur de la commande" },
  "oc.reviewPieces": { en: "Pieces", fr: "Pièces" },
  "oc.submitAssign": {
    en: "Save Order and Assign Tasks",
    fr: "Enregistrer la commande et affecter les tâches",
  },
  "oc.submitDraft": { en: "Save Order as Draft", fr: "Enregistrer la commande comme brouillon" },
  "oc.draftHint": {
    en: "Drafts keep every piece unassigned for later planning.",
    fr: "Les brouillons gardent toutes les pièces non affectées pour une planification ultérieure.",
  },
  "oc.submitting": { en: "Saving…", fr: "Enregistrement…" },

  // --- Toasts & validation --------------------------------------------------------------------
  "oc.createdToast": { en: "Order created", fr: "Commande créée" },
  "oc.createdToastDesc": {
    en: "{number} saved with {pieces} piece(s).",
    fr: "{number} enregistrée avec {pieces} pièce(s).",
  },
  "oc.draftToast": { en: "Draft order saved", fr: "Brouillon enregistré" },
  "oc.draftToastDesc": {
    en: "{number} saved as draft — pieces stay unassigned.",
    fr: "{number} enregistrée en brouillon — les pièces restent non affectées.",
  },
  "oc.createFailed": { en: "Could not create the order", fr: "Impossible de créer la commande" },
  "oc.errOrderNumber": { en: "Order number is required.", fr: "Le numéro de commande est obligatoire." },
  "oc.errOrderDate": { en: "Order date is required.", fr: "La date de commande est obligatoire." },
  "oc.errDescription": { en: "Description is required.", fr: "La description est obligatoire." },
  "oc.errCategory": { en: "Garment category is required.", fr: "La catégorie de vêtement est obligatoire." },
  "oc.errCustomerSelect": {
    en: "Select an existing customer or choose “New customer”.",
    fr: "Sélectionnez un client existant ou choisissez « Nouveau client ».",
  },
  "oc.errNewCustomer": {
    en: "New customer name and phone are required.",
    fr: "Le nom et le téléphone du nouveau client sont obligatoires.",
  },
  "oc.errPieceName": { en: "Every piece needs a name.", fr: "Chaque pièce doit avoir un nom." },
  "oc.errQuantity": {
    en: "Quantities must be between 1 and 500.",
    fr: "Les quantités doivent être comprises entre 1 et 500.",
  },
  "oc.errTotalValue": {
    en: "Order value must be a whole number between 0 and 100,000,000 FCFA.",
    fr: "La valeur de la commande doit être un nombre entier entre 0 et 100 000 000 FCFA.",
  },
};

export default entries;
