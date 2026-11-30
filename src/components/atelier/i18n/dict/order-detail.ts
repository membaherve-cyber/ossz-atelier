// OSSZ ATELIER — bilingual entries for the order details interface
// (order info, pieces, assignments, payments, profitability, activity).

import type { DictEntries } from "../core";

const entries: DictEntries = {
  // --- Page header & badges -----------------------------------------------------
  "od.back": { en: "Back to orders", fr: "Retour aux commandes" },
  "od.draft": { en: "Draft", fr: "Brouillon" },
  "od.value": { en: "Order value", fr: "Valeur de la commande" },
  "od.orderDate": { en: "Order date", fr: "Date de commande" },
  "od.delivery": { en: "Expected delivery", fr: "Livraison prévue" },
  "od.pieces": { en: "Pieces", fr: "Pièces" },
  "od.category": { en: "Category", fr: "Catégorie" },
  "od.customer": { en: "Customer", fr: "Client" },
  "od.contact": { en: "Contact", fr: "Contact" },
  "od.address": { en: "Address", fr: "Adresse" },
  "od.description": { en: "Description", fr: "Description" },
  "od.instructions": { en: "Instructions", fr: "Instructions" },
  "od.notes": { en: "Notes", fr: "Notes" },

  // --- Production tasks ------------------------------------------------------------
  "od.tasksTitle": { en: "Production tasks", fr: "Tâches de production" },
  "od.tasksSummary": { en: "{done}/{total} done · avg {progress}%", fr: "{done}/{total} terminée · moy. {progress} %" },
  "od.openTask": { en: "Open task", fr: "Ouvrir la tâche" },
  "od.unassigned": { en: "Unassigned", fr: "Non affectée" },
  "od.quantity": { en: "Qty: {count}", fr: "Qté : {count}" },
  "od.noTasksTitle": { en: "No production tasks yet", fr: "Aucune tâche de production" },
  "od.noTasksDesc": {
    en: "Add garment pieces to start production on this order.",
    fr: "Ajoutez des pièces de vêtement pour démarrer la production de cette commande.",
  },

  // --- Assign / reassign dialog ----------------------------------------------------------
  "od.assign": { en: "Assign", fr: "Affecter" },
  "od.assignTitle": { en: "Assign “{piece}”", fr: "Affecter « {piece} »" },
  "od.assignDesc": {
    en: "Choose a staff member to take over this piece.",
    fr: "Choisissez le membre du personnel qui prendra en charge cette pièce.",
  },
  "od.assignSelect": { en: "Staff member", fr: "Membre du personnel" },
  "od.assignNote": { en: "Note (optional)", fr: "Note (facultative)" },
  "od.assignConfirm": { en: "Assign staff", fr: "Affecter le personnel" },
  "od.assignToast": { en: "Piece assigned", fr: "Pièce affectée" },
  "od.assignFailed": { en: "Could not assign this piece", fr: "Impossible d'affecter cette pièce" },
  "od.errStaffRequired": { en: "Select a staff member first.", fr: "Sélectionnez d'abord un membre du personnel." },

  // --- Add piece dialog --------------------------------------------------------------------
  "od.addPiece": { en: "Add piece", fr: "Ajouter une pièce" },
  "od.addPieceTitle": { en: "Add a garment piece", fr: "Ajouter une pièce de vêtement" },
  "od.addPieceDesc": {
    en: "The piece is created as a new production task on this order.",
    fr: "La pièce est créée comme une nouvelle tâche de production sur cette commande.",
  },
  "od.addPieceToast": { en: "Piece added", fr: "Pièce ajoutée" },
  "od.addPieceFailed": { en: "Could not add this piece", fr: "Impossible d'ajouter cette pièce" },
  "od.errPieceName": { en: "Piece name is required.", fr: "Le nom de la pièce est obligatoire." },
  "od.errPieceQty": {
    en: "Quantity must be between 1 and 500.",
    fr: "La quantité doit être comprise entre 1 et 500.",
  },

  // --- Edit order dialog ----------------------------------------------------------------------
  "od.editTitle": { en: "Edit order {number}", fr: "Modifier la commande {number}" },
  "od.editDesc": {
    en: "Update order details. The linked customer cannot be changed.",
    fr: "Mettez à jour les détails de la commande. Le client associé ne peut pas être modifié.",
  },
  "od.updatedToast": { en: "Order updated", fr: "Commande modifiée" },
  "od.updateFailed": { en: "Could not update the order", fr: "Impossible de modifier la commande" },

  // --- Finalize draft ----------------------------------------------------------------------------
  "od.finalize": { en: "Finalize Order", fr: "Finaliser la commande" },
  "od.finalizeToast": { en: "Order finalized", fr: "Commande finalisée" },
  "od.finalizeFailed": { en: "Could not finalize the order", fr: "Impossible de finaliser la commande" },

  // --- Payments & financials --------------------------------------------------------------------------
  "od.payTitle": { en: "Payments and financials", fr: "Paiements et finances" },
  "od.finOrderValue": { en: "Order value", fr: "Valeur de la commande" },
  "od.finPaid": { en: "Payments received", fr: "Paiements reçus" },
  "od.finOutstanding": { en: "Outstanding balance", fr: "Solde restant" },
  "od.finMaterial": { en: "Material costs", fr: "Coûts des matériaux" },
  "od.finTransport": { en: "Transport costs", fr: "Coûts de transport" },
  "od.finOther": { en: "Other expenses", fr: "Autres dépenses" },
  "od.finLabour": { en: "Labour allocated", fr: "Main-d'œuvre affectée" },
  "od.finTotalCost": { en: "Total production cost", fr: "Coût total de production" },
  "od.finGross": { en: "Gross contribution", fr: "Contribution brute" },
  "od.finNoValue": {
    en: "No order value set yet — profitability shows once a value is saved.",
    fr: "Aucune valeur définie — la rentabilité s'affichera dès qu'une valeur sera enregistrée.",
  },
  "od.paymentsList": { en: "Payment history", fr: "Historique des paiements" },
  "od.noPayments": { en: "No payments recorded yet.", fr: "Aucun paiement enregistré pour le moment." },
  "od.outstandingAfter": { en: "Balance after: {amount}", fr: "Solde après : {amount}" },
  "od.recordPayment": { en: "Record payment", fr: "Enregistrer un paiement" },
  "od.payDialogTitle": { en: "Record a payment", fr: "Enregistrer un paiement" },
  "od.payDialogDesc": {
    en: "Customer payment received for order {number}.",
    fr: "Paiement client reçu pour la commande {number}.",
  },
  "od.payAmount": { en: "Amount (FCFA)", fr: "Montant (FCFA)" },
  "od.payDate": { en: "Payment date", fr: "Date du paiement" },
  "od.payMethod": { en: "Method", fr: "Méthode" },
  "od.payRef": { en: "Transaction reference (optional)", fr: "Référence de la transaction (facultative)" },
  "od.payNotes": { en: "Notes (optional)", fr: "Notes (facultatives)" },
  "od.paySubmit": { en: "Record payment", fr: "Enregistrer le paiement" },
  "od.payToast": { en: "Payment recorded", fr: "Paiement enregistré" },
  "od.payFailed": { en: "Could not record the payment", fr: "Impossible d'enregistrer le paiement" },
  "od.errPayAmount": { en: "Enter a valid amount.", fr: "Saisissez un montant valide." },
  "od.errPayDate": { en: "Payment date is required.", fr: "La date de paiement est obligatoire." },

  // --- Labour allocations ------------------------------------------------------------------------------
  "od.labourTitle": { en: "Labour cost allocation", fr: "Affectation de main-d'œuvre" },
  "od.labourHint": {
    en: "Attribute workshop labour cost to this order to compute its profitability.",
    fr: "Affectez le coût de main-d'œuvre de l'atelier à cette commande pour calculer sa rentabilité.",
  },
  "od.labourAmount": { en: "Amount (FCFA)", fr: "Montant (FCFA)" },
  "od.labourNote": { en: "Note (optional)", fr: "Note (facultative)" },
  "od.labourAdd": { en: "Allocate", fr: "Affecter" },
  "od.labourDelete": { en: "Delete allocation {id}", fr: "Supprimer l'affectation {id}" },
  "od.labourToast": { en: "Labour cost allocated", fr: "Coût de main-d'œuvre affecté" },
  "od.labourFailed": { en: "Could not allocate labour cost", fr: "Impossible d'affecter le coût de main-d'œuvre" },
  "od.labourDeleteToast": { en: "Allocation deleted", fr: "Affectation supprimée" },
  "od.labourDeleteFailed": { en: "Could not delete the allocation", fr: "Impossible de supprimer l'affectation" },
  "od.noLabour": { en: "No labour allocated to this order yet.", fr: "Aucune main-d'œuvre affectée à cette commande pour le moment." },
  "od.errLabourAmount": { en: "Enter a valid amount.", fr: "Saisissez un montant valide." },

  // --- Activity timeline -----------------------------------------------------------------------------------
  "od.activityTitle": { en: "Activity", fr: "Activité" },
  "od.activityEmpty": { en: "No activity recorded yet.", fr: "Aucune activité enregistrée pour le moment." },
  "od.loadFailed": { en: "Could not load the order", fr: "Impossible de charger la commande" },
  "od.notFound": { en: "Order not found", fr: "Commande introuvable" },
};

export default entries;
