// OSSZ ATELIER — bilingual entries for the ACCOUNTING module (financial
// dashboard, income & payments, expenses, payroll, advances, suppliers,
// purchases and financial reports). Domain label entries live here; label
// helpers (payMethodLabel, expenseStatusLabel, …) read the `acc.*` keys.

import type { DictEntries } from "../core";

const entries: DictEntries = {
  // --- Payment methods --------------------------------------------------------
  "acc.payMethod.CASH": { en: "Cash", fr: "Espèces" },
  "acc.payMethod.MTN_MOMO": { en: "MTN Mobile Money", fr: "MTN Mobile Money" },
  "acc.payMethod.ORANGE_MONEY": { en: "Orange Money", fr: "Orange Money" },
  "acc.payMethod.BANK_TRANSFER": { en: "Bank transfer", fr: "Virement bancaire" },
  "acc.payMethod.OTHER": { en: "Other", fr: "Autre" },

  // --- Expense domain -----------------------------------------------------------
  "acc.expStatus.DRAFT": { en: "Draft", fr: "Brouillon" },
  "acc.expStatus.PENDING": { en: "Pending approval", fr: "En attente d'approbation" },
  "acc.expStatus.APPROVED": { en: "Approved", fr: "Approuvée" },
  "acc.expStatus.REJECTED": { en: "Rejected", fr: "Rejetée" },
  "acc.expStatus.PAID": { en: "Paid", fr: "Payée" },
  "acc.group.MATERIALS": { en: "Materials and Supplies", fr: "Matériaux et fournitures" },
  "acc.group.TRANSPORT": { en: "Transportation and Logistics", fr: "Transport et logistique" },
  "acc.group.OPERATIONS": { en: "Workshop Operations", fr: "Atelier et exploitation" },
  "acc.group.PERSONNEL": { en: "Salaries and Personnel", fr: "Salaires et personnel" },
  "acc.group.ADMIN": { en: "Administrative Expenses", fr: "Frais administratifs" },
  "acc.group.OTHER": { en: "Other Expenses", fr: "Autres dépenses" },

  // --- Payroll -----------------------------------------------------------------
  "acc.remuneration.MONTHLY_FIXED": { en: "Fixed monthly salary", fr: "Salaire mensuel fixe" },
  "acc.remuneration.DAILY": { en: "Daily wage", fr: "Salaire journalier" },
  "acc.remuneration.WEEKLY": { en: "Weekly wage", fr: "Salaire hebdomadaire" },
  "acc.remuneration.TASK_BASED": { en: "Task-based remuneration", fr: "Rémunération à la tâche" },
  "acc.remuneration.COMMISSION": { en: "Commission", fr: "Commission" },
  "acc.remuneration.CUSTOM": { en: "Other agreed arrangement", fr: "Autre arrangement convenu" },
  "acc.payrollStatus.DRAFT": { en: "Draft", fr: "Brouillon" },
  "acc.payrollStatus.APPROVED": { en: "Approved", fr: "Approuvée" },
  "acc.payrollStatus.PARTIALLY_PAID": { en: "Partially paid", fr: "Partiellement payée" },
  "acc.payrollStatus.PAID": { en: "Paid", fr: "Payée" },
  "acc.linePayStatus.PENDING": { en: "Pending", fr: "En attente" },
  "acc.linePayStatus.PAID": { en: "Paid", fr: "Payée" },
  "acc.profileStatus.ACTIVE": { en: "Active", fr: "Active" },
  "acc.profileStatus.INACTIVE": { en: "Inactive", fr: "Inactive" },
  "acc.frequency.MONTHLY": { en: "Monthly", fr: "Mensuelle" },
  "acc.frequency.WEEKLY": { en: "Weekly", fr: "Hebdomadaire" },
  "acc.frequency.DAILY": { en: "Daily", fr: "Journalière" },

  // --- Advances -------------------------------------------------------------------
  "acc.advStatus.PENDING_APPROVAL": { en: "Pending approval", fr: "En attente d'approbation" },
  "acc.advStatus.APPROVED": { en: "Approved", fr: "Approuvée" },
  "acc.advStatus.DISBURSED": { en: "Disbursed", fr: "Décaissée" },
  "acc.advStatus.PARTIALLY_RECOVERED": { en: "Partially recovered", fr: "Partiellement recouvrée" },
  "acc.advStatus.FULLY_RECOVERED": { en: "Fully recovered", fr: "Totalement recouvrée" },
  "acc.advStatus.CANCELLED": { en: "Cancelled", fr: "Annulée" },
  "acc.recSource.MANUAL": { en: "Manual entry", fr: "Saisie manuelle" },
  "acc.recSource.PAYROLL": { en: "Payroll deduction", fr: "Retenu sur salaire" },

  // --- Purchases ---------------------------------------------------------------------
  "acc.purchasePay.UNPAID": { en: "Unpaid", fr: "Non payé" },
  "acc.purchasePay.PARTIALLY_PAID": { en: "Partially paid", fr: "Partiellement payé" },
  "acc.purchasePay.PAID": { en: "Paid", fr: "Payé" },

  // --- Date range presets ---------------------------------------------------------------
  "acc.range.today": { en: "Today", fr: "Aujourd'hui" },
  "acc.range.week": { en: "This week", fr: "Cette semaine" },
  "acc.range.month": { en: "This month", fr: "Ce mois" },
  "acc.range.lastMonth": { en: "Last month", fr: "Mois dernier" },
  "acc.range.year": { en: "This year", fr: "Cette année" },
  "acc.range.custom": { en: "Custom", fr: "Personnalisé" },

  // =====================================================================
  // Shared UI strings across accounting views
  // =====================================================================

  "acc.loadError": { en: "Could not load the data", fr: "Impossible de charger les données" },
  "acc.toast.unexpected": { en: "Unexpected error. Please try again.", fr: "Erreur inattendue. Veuillez réessayer." },
  "acc.shared.from": { en: "From", fr: "Du" },
  "acc.shared.to": { en: "To", fr: "Au" },
  "acc.shared.amount": { en: "Amount", fr: "Montant" },
  "acc.shared.date": { en: "Date", fr: "Date" },
  "acc.shared.method": { en: "Payment method", fr: "Mode de paiement" },
  "acc.shared.status": { en: "Status", fr: "Statut" },
  "acc.shared.staff": { en: "Staff", fr: "Personnel" },
  "acc.shared.order": { en: "Order", fr: "Commande" },
  "acc.shared.customer": { en: "Customer", fr: "Client" },
  "acc.shared.supplier": { en: "Supplier", fr: "Fournisseur" },
  "acc.shared.notes": { en: "Notes", fr: "Notes" },
  "acc.shared.remarks": { en: "Remarks", fr: "Observations" },
  "acc.shared.description": { en: "Description", fr: "Description" },
  "acc.shared.outstanding": { en: "Outstanding", fr: "Reste à payer" },
  "acc.shared.transactionRef": { en: "Transaction reference", fr: "Référence de transaction" },
  "acc.shared.approve": { en: "Approve", fr: "Approuver" },
  "acc.shared.approving": { en: "Approving…", fr: "Approbation…" },
  "acc.shared.markPaid": { en: "Mark paid", fr: "Marquer payé" },
  "acc.shared.saving": { en: "Saving…", fr: "Enregistrement…" },
  "acc.shared.clearFilters": { en: "Clear filters", fr: "Effacer les filtres" },
  "acc.shared.receipt": { en: "Receipt", fr: "Justificatif" },
  "acc.shared.receiptHint": {
    en: "Image only, 700 KB maximum. Attached to the record once saved.",
    fr: "Image uniquement, 700 Ko maximum. Joint à l'enregistrement une fois sauvegardé.",
  },
  "acc.shared.receiptImageOnly": {
    en: "Receipt must be an image",
    fr: "Le justificatif doit être une image",
  },
  "acc.shared.receiptTooLarge": {
    en: "Receipt too large (over 700 KB)",
    fr: "Justificatif trop volumineux (plus de 700 Ko)",
  },
  "acc.shared.receiptTooLargeDesc": {
    en: "File size: {size} KB. Use a smaller image.",
    fr: "Taille du fichier : {size} Ko. Utilisez une image plus légère.",
  },
  "acc.shared.receiptReadFailed": {
    en: "Could not read the receipt file",
    fr: "Impossible de lire le justificatif",
  },
  "acc.shared.remove": { en: "Remove", fr: "Retirer" },

  // =====================================================================
  // Financial dashboard
  // =====================================================================

  "acc.dash.title": { en: "Financial Dashboard", fr: "Tableau de bord financier" },
  "acc.dash.subtitle": {
    en: "Revenue, expenses and operating results at a glance",
    fr: "Revenus, dépenses et résultat d'exploitation en un coup d'œil",
  },
  "acc.dash.refresh": { en: "Refresh", fr: "Actualiser" },
  "acc.dash.loadErrorFallback": {
    en: "The dashboard could not be loaded.",
    fr: "Le tableau de bord n'a pas pu être chargé.",
  },
  "acc.dash.card.totalRevenue": { en: "Total revenue", fr: "Revenu total" },
  "acc.dash.card.paymentsReceived": { en: "Payments received", fr: "Paiements reçus" },
  "acc.dash.card.outstandingBalances": { en: "Outstanding balances", fr: "Soldes clients restant" },
  "acc.dash.card.totalExpenses": { en: "Total expenses", fr: "Dépenses totales" },
  "acc.dash.card.pendingExpenses": { en: "Pending expenses", fr: "Dépenses en attente" },
  "acc.dash.card.totalSalaries": { en: "Total salaries", fr: "Salaires totaux" },
  "acc.dash.card.salariesOutstanding": { en: "Salaries outstanding", fr: "Salaires restant à payer" },
  "acc.dash.card.advancesOutstanding": { en: "Advances outstanding", fr: "Avances restant à recouvrer" },
  "acc.dash.card.incentivesPayable": { en: "Incentives payable", fr: "Primes à payer" },
  "acc.dash.card.netOperatingResult": { en: "Net operating result", fr: "Résultat net d'exploitation" },
  "acc.dash.card.negativeResult": { en: "Operating loss", fr: "Perte d'exploitation" },
  "acc.dash.card.positiveResult": { en: "Operating profit", fr: "Bénéfice d'exploitation" },
  "acc.dash.card.balancedResult": { en: "Break-even", fr: "Équilibre" },
  "acc.dash.card.currentMonthRevenue": { en: "Revenue this month", fr: "Revenu du mois" },
  "acc.dash.card.currentMonthExpenses": { en: "Expenses this month", fr: "Dépenses du mois" },
  "acc.dash.chart.revenueExpenses": { en: "Revenue vs expenses", fr: "Revenus et dépenses" },
  "acc.dash.chart.categories": { en: "Expenses by category", fr: "Dépenses par catégorie" },
  "acc.dash.chart.monthly": { en: "Monthly performance", fr: "Performance mensuelle" },
  "acc.dash.chart.noData": { en: "No data to display", fr: "Aucune donnée à afficher" },
  "acc.dash.chart.noDataDesc": {
    en: "No financial activity was recorded for this period.",
    fr: "Aucune activité financière enregistrée sur cette période.",
  },
  "acc.dash.chart.noCategories": {
    en: "No counted expenses in this period.",
    fr: "Aucune dépense comptabilisée sur cette période.",
  },
  "acc.dash.legend.revenue": { en: "Revenue", fr: "Revenu" },
  "acc.dash.legend.payments": { en: "Payments", fr: "Paiements" },
  "acc.dash.legend.expenses": { en: "Expenses", fr: "Dépenses" },
  "acc.dash.footerNote": {
    en: "Figures cover the selected period. Expenses are counted once approved or paid.",
    fr: "Les chiffres couvrent la période sélectionnée. Les dépenses approuvées ou payées sont comptabilisées.",
  },

  // =====================================================================
  // Income & payments
  // =====================================================================

  "acc.inc.title": { en: "Income and Payments", fr: "Revenus et paiements" },
  "acc.inc.subtitle": {
    en: "Customer payments received against orders",
    fr: "Paiements clients reçus sur les commandes",
  },
  "acc.inc.searchPlaceholder": {
    en: "Search reference, order, customer…",
    fr: "Rechercher référence, commande, client…",
  },
  "acc.inc.filterOrder": { en: "Order", fr: "Commande" },
  "acc.inc.immutable": {
    en: "Payment history is immutable — entries cannot be edited or deleted.",
    fr: "L'historique des paiements est définitif — les écritures ne peuvent être ni modifiées ni supprimées.",
  },
  "acc.inc.recordPayment": { en: "Record payment", fr: "Enregistrer un paiement" },
  "acc.inc.list.title": { en: "Payment history", fr: "Historique des paiements" },
  "acc.inc.summary.outstanding": { en: "Outstanding balances", fr: "Reste à payer" },
  "acc.inc.summary.ordersHint": {
    en: "Across {count} orders",
    fr: "Sur {count} commandes",
  },
  "acc.inc.summary.ordersWithBalance": {
    en: "Orders with balance",
    fr: "Commandes avec solde",
  },
  "acc.inc.summary.paymentsCount": {
    en: "Payments recorded",
    fr: "Paiements enregistrés",
  },
  "acc.inc.col.reference": { en: "Reference", fr: "Référence" },
  "acc.inc.col.date": { en: "Date", fr: "Date" },
  "acc.inc.col.order": { en: "Order / customer", fr: "Commande / client" },
  "acc.inc.col.outstandingAfter": { en: "Outstanding after", fr: "Reste à payer après" },
  "acc.inc.col.recordedBy": { en: "Recorded by", fr: "Enregistré par" },
  "acc.inc.empty.title": { en: "No payments yet", fr: "Aucun paiement" },
  "acc.inc.empty.desc": {
    en: "Customer payments will appear here once recorded.",
    fr: "Les paiements clients apparaîtront ici dès qu'ils seront enregistrés.",
  },
  "acc.inc.empty.filtered": {
    en: "No payments match the current filters.",
    fr: "Aucun paiement ne correspond aux filtres actuels.",
  },
  "acc.inc.dialog.title": { en: "Record a payment", fr: "Enregistrer un paiement" },
  "acc.inc.dialog.description": {
    en: "Apply an amount received from a customer to one of their orders.",
    fr: "Imputer un montant reçu d'un client sur l'une de ses commandes.",
  },
  "acc.inc.dialog.orderPlaceholder": { en: "Select an order", fr: "Sélectionner une commande" },
  "acc.inc.dialog.orderValue": { en: "Order value", fr: "Valeur de la commande" },
  "acc.inc.dialog.received": { en: "Received", fr: "Reçu" },
  "acc.inc.dialog.outstandingBalance": { en: "Outstanding balance", fr: "Reste à payer" },
  "acc.inc.toast.selectOrder": {
    en: "Select an order first",
    fr: "Sélectionnez d'abord une commande",
  },
  "acc.inc.toast.selectOrderDesc": {
    en: "The payment must be applied to an order.",
    fr: "Le paiement doit être imputé sur une commande.",
  },
  "acc.inc.toast.invalidAmount": {
    en: "Invalid amount",
    fr: "Montant invalide",
  },
  "acc.inc.toast.invalidAmountDesc": {
    en: "Enter a positive whole number in FCFA.",
    fr: "Saisissez un nombre entier positif en FCFA.",
  },
  "acc.inc.toast.exceeds": {
    en: "Amount exceeds the outstanding balance",
    fr: "Le montant dépasse le reste à payer",
  },
  "acc.inc.toast.exceedsDesc": {
    en: "Maximum remaining: {max}.",
    fr: "Reste maximum : {max}.",
  },
  "acc.inc.toast.missingDate": { en: "Payment date required", fr: "Date de paiement requise" },
  "acc.inc.toast.missingDateDesc": {
    en: "Choose the date the amount was received.",
    fr: "Choisissez la date à laquelle le montant a été reçu.",
  },
  "acc.inc.toast.recorded": { en: "Payment recorded", fr: "Paiement enregistré" },
  "acc.inc.toast.recordedDesc": {
    en: "{amount} — receipt {reference}.",
    fr: "{amount} — reçu {reference}.",
  },
  "acc.inc.toast.failed": {
    en: "Payment could not be recorded",
    fr: "Le paiement n'a pas pu être enregistré",
  },

  // =====================================================================
  // Expenses
  // =====================================================================

  "acc.exp.title": { en: "Expenses", fr: "Dépenses" },
  "acc.exp.subtitle": {
    en: "Workshop expenses with approval workflow and payment tracking",
    fr: "Dépenses de l'atelier avec circuit d'approbation et suivi des règlements",
  },
  "acc.exp.tab.expenses": { en: "Expenses", fr: "Dépenses" },
  "acc.exp.tab.categories": { en: "Categories", fr: "Catégories" },
  "acc.exp.new": { en: "New expense", fr: "Nouvelle dépense" },
  "acc.exp.searchPlaceholder": {
    en: "Search description, payee, reference…",
    fr: "Rechercher description, bénéficiaire, référence…",
  },
  "acc.exp.filterCategory": { en: "Category", fr: "Catégorie" },
  "acc.exp.list.title": { en: "Expense register", fr: "Registre des dépenses" },
  "acc.exp.col.reference": { en: "Reference / date", fr: "Référence / date" },
  "acc.exp.col.description": { en: "Description", fr: "Description" },
  "acc.exp.col.category": { en: "Category", fr: "Catégorie" },
  "acc.exp.col.dateIncurred": { en: "Date incurred", fr: "Date d'engagement" },
  "acc.exp.col.payee": { en: "Payee", fr: "Bénéficiaire" },
  "acc.exp.col.order": { en: "Order / staff", fr: "Commande / personnel" },
  "acc.exp.col.paidOn": { en: "Paid on", fr: "Payée le" },
  "acc.exp.empty.title": { en: "No expenses", fr: "Aucune dépense" },
  "acc.exp.empty.desc": {
    en: "Recorded workshop expenses will appear here.",
    fr: "Les dépenses de l'atelier enregistrées apparaîtront ici.",
  },
  "acc.exp.empty.filtered": {
    en: "No expenses match the current filters.",
    fr: "Aucune dépense ne correspond aux filtres actuels.",
  },
  "acc.exp.action.submit": { en: "Submit", fr: "Soumettre" },
  "acc.exp.action.reject": { en: "Reject", fr: "Rejeter" },
  "acc.exp.action.markPaid": { en: "Mark paid", fr: "Marquer payée" },
  "acc.exp.dialog.newTitle": { en: "New expense", fr: "Nouvelle dépense" },
  "acc.exp.dialog.newDesc": {
    en: "Describe the expense, amount and payment details.",
    fr: "Décrivez la dépense, le montant et les modalités de règlement.",
  },
  "acc.exp.dialog.editTitle": {
    en: "Edit expense {reference}",
    fr: "Modifier la dépense {reference}",
  },
  "acc.exp.dialog.editDesc": {
    en: "Adjust the expense while it is still editable.",
    fr: "Ajustez la dépense tant qu'elle est modifiable.",
  },
  "acc.exp.dialog.categoryPlaceholder": { en: "Select a category", fr: "Sélectionner une catégorie" },
  "acc.exp.dialog.paymentDate": { en: "Payment date", fr: "Date de règlement" },
  "acc.exp.dialog.noOrder": { en: "No linked order", fr: "Aucune commande liée" },
  "acc.exp.dialog.noStaff": { en: "No responsible staff", fr: "Aucun responsable" },
  "acc.exp.toast.categoryTitle": { en: "Select a category", fr: "Sélectionnez une catégorie" },
  "acc.exp.toast.categoryDesc": {
    en: "Every expense belongs to a category.",
    fr: "Chaque dépense appartient à une catégorie.",
  },
  "acc.exp.toast.descriptionTitle": { en: "Description required", fr: "Description requise" },
  "acc.exp.toast.descriptionDesc": {
    en: "Describe the expense in at least 2 characters.",
    fr: "Décrivez la dépense en au moins 2 caractères.",
  },
  "acc.exp.toast.amountTitle": { en: "Invalid amount", fr: "Montant invalide" },
  "acc.exp.toast.amountDesc": {
    en: "Enter a positive whole number in FCFA.",
    fr: "Saisissez un nombre entier positif en FCFA.",
  },
  "acc.exp.toast.dateTitle": { en: "Date required", fr: "Date requise" },
  "acc.exp.toast.dateDesc": {
    en: "Choose the date the expense was incurred.",
    fr: "Choisissez la date d'engagement de la dépense.",
  },
  "acc.exp.toast.created": { en: "Expense recorded", fr: "Dépense enregistrée" },
  "acc.exp.toast.createdDesc": {
    en: "{amount} has been added to the register.",
    fr: "{amount} a été ajoutée au registre.",
  },
  "acc.exp.toast.updated": { en: "Expense updated", fr: "Dépense mise à jour" },
  "acc.exp.toast.updatedDesc": {
    en: "{reference} has been updated.",
    fr: "{reference} a été mise à jour.",
  },
  "acc.exp.toast.saveFailed": {
    en: "Expense could not be saved",
    fr: "La dépense n'a pas pu être enregistrée",
  },
  "acc.exp.toast.submitted": { en: "Expense submitted", fr: "Dépense soumise" },
  "acc.exp.toast.submittedDesc": {
    en: "{reference} is awaiting approval.",
    fr: "{reference} est en attente d'approbation.",
  },
  "acc.exp.toast.submitFailed": {
    en: "Expense could not be submitted",
    fr: "La dépense n'a pas pu être soumise",
  },
  "acc.exp.toast.approved": { en: "Expense approved", fr: "Dépense approuvée" },
  "acc.exp.toast.approvedDesc": {
    en: "{reference} is approved and can now be paid.",
    fr: "{reference} est approuvée et peut être réglée.",
  },
  "acc.exp.toast.approveFailed": {
    en: "Expense could not be approved",
    fr: "La dépense n'a pas pu être approuvée",
  },
  "acc.exp.toast.rejected": { en: "Expense rejected", fr: "Dépense rejetée" },
  "acc.exp.toast.rejectedDesc": {
    en: "{reference} has been rejected.",
    fr: "{reference} a été rejetée.",
  },
  "acc.exp.toast.rejectFailed": {
    en: "Expense could not be rejected",
    fr: "La dépense n'a pas pu être rejetée",
  },
  "acc.exp.toast.reasonTitle": { en: "Rejection reason required", fr: "Motif de rejet requis" },
  "acc.exp.toast.reasonDesc": {
    en: "Explain the rejection in at least 3 characters.",
    fr: "Justifiez le rejet en au moins 3 caractères.",
  },
  "acc.exp.toast.paid": { en: "Expense paid", fr: "Dépense payée" },
  "acc.exp.toast.paidDesc": {
    en: "{reference} — {amount} settled.",
    fr: "{reference} — {amount} réglée.",
  },
  "acc.exp.toast.paidFailed": {
    en: "Payment could not be recorded",
    fr: "Le règlement n'a pas pu être enregistré",
  },
  "acc.exp.confirm.title": { en: "Approve this expense?", fr: "Approuver cette dépense ?" },
  "acc.exp.confirm.description": {
    en: "{reference} — {amount}. Approved expenses become payable and are counted in financial reports.",
    fr: "{reference} — {amount}. Les dépenses approuvées deviennent payables et sont comptabilisées dans les rapports financiers.",
  },
  "acc.exp.reject.title": { en: "Reject expense", fr: "Rejeter la dépense" },
  "acc.exp.reject.description": {
    en: "{reference} — provide a reason recorded in the expense remarks.",
    fr: "{reference} — indiquez un motif consigné dans les observations de la dépense.",
  },
  "acc.exp.reject.reason": { en: "Rejection reason", fr: "Motif du rejet" },
  "acc.exp.reject.reasonPlaceholder": {
    en: "Why is this expense rejected?",
    fr: "Pourquoi cette dépense est-elle rejetée ?",
  },
  "acc.exp.reject.confirm": { en: "Reject expense", fr: "Rejeter la dépense" },
  "acc.exp.markPaid.title": { en: "Mark expense as paid", fr: "Marquer la dépense payée" },
  "acc.exp.markPaid.description": {
    en: "{reference} — {amount}. Record the settlement date and method.",
    fr: "{reference} — {amount}. Renseignez la date et le mode de règlement.",
  },
  "acc.exp.markPaid.payee": { en: "Payee: {payee}", fr: "Bénéficiaire : {payee}" },
  "acc.exp.receipt.title": { en: "Receipt", fr: "Justificatif" },
  "acc.exp.receipt.description": {
    en: "The receipt file is stored with the expense record.",
    fr: "Le justificatif est conservé avec la fiche de dépense.",
  },
  "acc.exp.receipt.attached": { en: "Receipt attached", fr: "Justificatif joint" },
  "acc.exp.receipt.view": { en: "View receipt", fr: "Voir le justificatif" },
  "acc.exp.receipt.note": {
    en: "File “{name}” attached to {reference}. Preview is not available; the image is kept with the server record.",
    fr: "Fichier « {name} » joint à {reference}. L'aperçu n'est pas disponible ; l'image est conservée côté serveur.",
  },

  // --- Expense categories ---------------------------------------------------------

  "acc.cat.title": { en: "Expense categories", fr: "Catégories de dépenses" },
  "acc.cat.new": { en: "New category", fr: "Nouvelle catégorie" },
  "acc.cat.active": { en: "Active", fr: "Active" },
  "acc.cat.inactive": { en: "Inactive", fr: "Inactive" },
  "acc.cat.noDescription": { en: "No description", fr: "Aucune description" },
  "acc.cat.expenseCount": { en: "{count} expenses", fr: "{count} dépenses" },
  "acc.cat.toggleAria": { en: "Activate category {name}", fr: "Activer la catégorie {name}" },
  "acc.cat.empty.title": { en: "No categories", fr: "Aucune catégorie" },
  "acc.cat.empty.desc": {
    en: "Create expense categories to classify spending.",
    fr: "Créez des catégories pour classer les dépenses.",
  },
  "acc.cat.dialog.newTitle": { en: "New category", fr: "Nouvelle catégorie" },
  "acc.cat.dialog.editTitle": { en: "Edit category", fr: "Modifier la catégorie" },
  "acc.cat.dialog.description": {
    en: "Categories group expenses and feed the financial reports.",
    fr: "Les catégories regroupent les dépenses et alimentent les rapports financiers.",
  },
  "acc.cat.dialog.name": { en: "Name", fr: "Nom" },
  "acc.cat.dialog.group": { en: "Group", fr: "Groupe" },
  "acc.cat.dialog.descriptionField": { en: "Description", fr: "Description" },
  "acc.cat.toast.nameTitle": { en: "Name required", fr: "Nom requis" },
  "acc.cat.toast.nameDesc": {
    en: "Enter a name of at least 2 characters.",
    fr: "Saisissez un nom d'au moins 2 caractères.",
  },
  "acc.cat.toast.created": { en: "Category created", fr: "Catégorie créée" },
  "acc.cat.toast.updated": { en: "Category updated", fr: "Catégorie mise à jour" },
  "acc.cat.toast.activated": { en: "Category activated", fr: "Catégorie activée" },
  "acc.cat.toast.deactivated": { en: "Category deactivated", fr: "Catégorie désactivée" },
  "acc.cat.toast.saveFailed": {
    en: "Category could not be saved",
    fr: "La catégorie n'a pas pu être enregistrée",
  },
  "acc.cat.toast.toggleFailed": {
    en: "Category could not be updated",
    fr: "La catégorie n'a pas pu être mise à jour",
  },

  // =====================================================================
  // Salaries & payroll
  // =====================================================================

  "acc.pay.title": { en: "Salaries and Payroll", fr: "Salaires et paie" },
  "acc.pay.subtitle": {
    en: "Salary profiles, payroll periods and salary payments",
    fr: "Profils salariaux, périodes de paie et règlements des salaires",
  },
  "acc.pay.confidential": {
    en: "Confidential — accounting access only. Salary information must not be shared.",
    fr: "Confidentiel — accès comptabilité uniquement. Les informations salariales ne doivent pas être diffusées.",
  },
  "acc.pay.tab.periods": { en: "Payroll periods", fr: "Périodes de paie" },
  "acc.pay.tab.profiles": { en: "Salary profiles", fr: "Profils salariaux" },
  "acc.pay.tab.incentives": { en: "Incentive payments", fr: "Paiement des primes" },
  "acc.pay.periods.title": { en: "Payroll periods", fr: "Périodes de paie" },
  "acc.pay.newPeriod": { en: "New payroll period", fr: "Nouvelle période" },
  "acc.pay.periods.col.label": { en: "Period", fr: "Période" },
  "acc.pay.periods.col.period": { en: "Dates", fr: "Dates" },
  "acc.pay.periods.col.lines": { en: "Lines", fr: "Lignes" },
  "acc.pay.periods.col.netPay": { en: "Net pay total", fr: "Total net à payer" },
  "acc.pay.periods.col.paid": { en: "Paid", fr: "Payé" },
  "acc.pay.periods.emptyTitle": { en: "No payroll periods", fr: "Aucune période de paie" },
  "acc.pay.periods.emptyDescManage": {
    en: "Create a payroll period to draft salary lines from active salary profiles.",
    fr: "Créez une période de paie pour générer les lignes de salaire depuis les profils actifs.",
  },
  "acc.pay.periods.emptyDescView": {
    en: "Payroll periods created by accounting will appear here.",
    fr: "Les périodes de paie créées par la comptabilité apparaîtront ici.",
  },
  "acc.pay.dialog.newTitle": { en: "New payroll period", fr: "Nouvelle période de paie" },
  "acc.pay.dialog.newDesc": {
    en: "Lines are auto-drafted from active salary profiles and remain editable while the period is a draft.",
    fr: "Les lignes sont générées depuis les profils salariaux actifs et restent modifiables tant que la période est un brouillon.",
  },
  "acc.pay.dialog.payrollWord": { en: "Payroll", fr: "Paie" },
  "acc.pay.dialog.label": { en: "Label", fr: "Libellé" },
  "acc.pay.dialog.start": { en: "Period start", fr: "Début de période" },
  "acc.pay.dialog.end": { en: "Period end", fr: "Fin de période" },
  "acc.pay.dialog.effectiveDate": { en: "Effective date", fr: "Date d'effet" },
  "acc.pay.dialog.prefillHint": {
    en: "Prefilled for the current month — adjust if needed.",
    fr: "Prérempli pour le mois en cours — ajustez si nécessaire.",
  },
  "acc.pay.toast.labelTitle": { en: "Label required", fr: "Libellé requis" },
  "acc.pay.toast.labelDesc": {
    en: "Give the period a recognizable label (e.g. “January 2027 Payroll”).",
    fr: "Donnez à la période un libellé reconnaissable (ex. « Paie janvier 2027 »).",
  },
  "acc.pay.toast.periodTitle": { en: "Invalid period dates", fr: "Dates de période invalides" },
  "acc.pay.toast.periodDesc": {
    en: "The period start must be on or before the period end.",
    fr: "Le début de période doit précéder ou égaler la fin de période.",
  },
  "acc.pay.toast.periodCreated": { en: "Payroll period created", fr: "Période de paie créée" },
  "acc.pay.toast.periodCreatedDesc": {
    en: "{label} — {count} salary line(s) drafted.",
    fr: "{label} — {count} ligne(s) de salaire générée(s).",
  },
  "acc.pay.toast.periodFailed": {
    en: "Period could not be created",
    fr: "La période n'a pas pu être créée",
  },
  "acc.pay.toast.detailFailed": {
    en: "Period details could not be loaded",
    fr: "Le détail de la période n'a pas pu être chargé",
  },
  "acc.pay.toast.notesSaved": { en: "Notes saved", fr: "Notes enregistrées" },
  "acc.pay.toast.notesFailed": {
    en: "Notes could not be saved",
    fr: "Les notes n'ont pas pu être enregistrées",
  },
  "acc.pay.toast.approved": { en: "Payroll approved", fr: "Paie approuvée" },
  "acc.pay.toast.approvedDesc": {
    en: "{label} is approved — lines can now be paid.",
    fr: "{label} est approuvée — les lignes peuvent être réglées.",
  },
  "acc.pay.toast.approveFailed": {
    en: "Payroll could not be approved",
    fr: "La paie n'a pas pu être approuvée",
  },
  "acc.pay.confirm.title": { en: "Approve this payroll period?", fr: "Approuver cette période de paie ?" },
  "acc.pay.confirm.description": {
    en: "{label} — approving locks the salary lines; they can then only be paid, not edited.",
    fr: "{label} — l'approbation verrouille les lignes de salaire ; elles ne pourront plus qu'être payées.",
  },
  "acc.pay.detail.createdBy": { en: "Created by {name}", fr: "Créée par {name}" },
  "acc.pay.detail.approvedBy": { en: "Approved by {name}", fr: "Approuvée par {name}" },
  "acc.pay.detail.noLines": {
    en: "No salary lines — check that active salary profiles exist.",
    fr: "Aucune ligne de salaire — vérifiez que des profils salariaux actifs existent.",
  },
  "acc.pay.line.base": { en: "Base", fr: "Base" },
  "acc.pay.line.allowances": { en: "Allowances", fr: "Indemnités" },
  "acc.pay.line.bonuses": { en: "Bonuses", fr: "Primes" },
  "acc.pay.line.deductions": { en: "Deductions", fr: "Retenues" },
  "acc.pay.line.advances": { en: "Advances recovered", fr: "Avances recouvrées" },
  "acc.pay.line.netPay": { en: "Net pay", fr: "Net à payer" },
  "acc.pay.lineDialog.title": { en: "Edit salary line", fr: "Modifier la ligne de salaire" },
  "acc.pay.lineDialog.description": {
    en: "Adjust the pay components for {staff}. The net pay is recomputed server-side.",
    fr: "Ajustez les composantes de salaire de {staff}. Le net à payer est recalculé côté serveur.",
  },
  "acc.pay.toast.lineInvalid": { en: "Invalid value", fr: "Valeur invalide" },
  "acc.pay.toast.lineInvalidDesc": {
    en: "“{field}” must be a positive whole number.",
    fr: "« {field} » doit être un nombre entier positif.",
  },
  "acc.pay.toast.lineSaved": { en: "Salary line saved", fr: "Ligne de salaire enregistrée" },
  "acc.pay.toast.lineSaveFailed": {
    en: "Line could not be saved",
    fr: "La ligne n'a pas pu être enregistrée",
  },
  "acc.pay.payDialog.title": { en: "Record salary payment", fr: "Enregistrer le paiement du salaire" },
  "acc.pay.payDialog.description": {
    en: "{staff} — net pay {amount}. Salary payments are recorded, never auto-executed.",
    fr: "{staff} — net à payer {amount}. Les règlements de salaire sont enregistrés, jamais exécutés automatiquement.",
  },
  "acc.pay.toast.linePaid": { en: "Salary payment recorded", fr: "Paiement de salaire enregistré" },
  "acc.pay.toast.linePaidDesc": {
    en: "{staff} — {amount} settled.",
    fr: "{staff} — {amount} réglé.",
  },
  "acc.pay.toast.linePayFailed": {
    en: "Salary payment could not be recorded",
    fr: "Le paiement de salaire n'a pas pu être enregistré",
  },
  "acc.pay.toast.missingDate": { en: "Date required", fr: "Date requise" },
  "acc.pay.toast.missingDateDesc": {
    en: "Choose the payment date.",
    fr: "Choisissez la date de paiement.",
  },
  "acc.pay.profiles.title": { en: "Salary profiles", fr: "Profils salariaux" },
  "acc.pay.newProfile": { en: "New profile", fr: "Nouveau profil" },
  "acc.pay.profiles.col.type": { en: "Remuneration", fr: "Rémunération" },
  "acc.pay.profiles.col.rate": { en: "Rate", fr: "Taux" },
  "acc.pay.profiles.col.allowance": { en: "Allowance", fr: "Indemnité" },
  "acc.pay.profiles.col.effective": { en: "Effective from", fr: "En vigueur depuis" },
  "acc.pay.profiles.col.frequency": { en: "Frequency", fr: "Périodicité" },
  "acc.pay.profiles.emptyTitle": { en: "No salary profiles", fr: "Aucun profil salarial" },
  "acc.pay.profiles.emptyDescManage": {
    en: "Create a salary profile per staff member to feed payroll drafts.",
    fr: "Créez un profil salarial par employé pour alimenter les paies.",
  },
  "acc.pay.profiles.emptyDescView": {
    en: "Salary profiles created by accounting will appear here.",
    fr: "Les profils salariaux créés par la comptabilité apparaîtront ici.",
  },
  "acc.pay.profileDialog.newTitle": { en: "New salary profile", fr: "Nouveau profil salarial" },
  "acc.pay.profileDialog.editTitle": { en: "Edit salary profile", fr: "Modifier le profil salarial" },
  "acc.pay.profileDialog.description": {
    en: "Remuneration structure for one staff member (confidential).",
    fr: "Structure de rémunération d'un employé (confidentiel).",
  },
  "acc.pay.profileDialog.selectStaff": { en: "Select staff", fr: "Sélectionner l'employé" },
  "acc.pay.toast.selectStaff": { en: "Select a staff member", fr: "Sélectionnez un employé" },
  "acc.pay.toast.selectStaffDesc": {
    en: "The salary profile must belong to a staff account.",
    fr: "Le profil salarial doit être rattaché à un compte employé.",
  },
  "acc.pay.toast.rateInvalid": { en: "Invalid rate", fr: "Taux invalide" },
  "acc.pay.toast.rateInvalidDesc": {
    en: "Enter a positive whole number in FCFA.",
    fr: "Saisissez un nombre entier positif en FCFA.",
  },
  "acc.pay.toast.allowanceInvalid": { en: "Invalid allowance", fr: "Indemnité invalide" },
  "acc.pay.toast.allowanceInvalidDesc": {
    en: "Allowance must be a positive whole number (0 if none).",
    fr: "L'indemnité doit être un nombre entier positif (0 si aucune).",
  },
  "acc.pay.toast.profileCreated": { en: "Salary profile created", fr: "Profil salarial créé" },
  "acc.pay.toast.profileCreatedDesc": {
    en: "Rate: {rate}. The profile feeds future payroll drafts.",
    fr: "Taux : {rate}. Le profil alimentera les futures paies.",
  },
  "acc.pay.toast.profileUpdated": { en: "Salary profile updated", fr: "Profil salarial mis à jour" },
  "acc.pay.toast.profileFailed": {
    en: "Profile could not be saved",
    fr: "Le profil n'a pas pu être enregistré",
  },
  "acc.pay.incentives.title": { en: "Incentive payments", fr: "Paiement des primes" },
  "acc.pay.incentives.col.period": { en: "Period", fr: "Période" },
  "acc.pay.incentives.col.approved": { en: "Approved", fr: "Approuvée" },
  "acc.pay.incentives.emptyTitle": { en: "No incentive payables", fr: "Aucune prime à payer" },
  "acc.pay.incentives.emptyDesc": {
    en: "Approved staff incentives awaiting payment appear here.",
    fr: "Les primes du personnel approuvées en attente de paiement apparaîtront ici.",
  },
  "acc.pay.incentiveDialog.title": { en: "Pay incentive", fr: "Payer la prime" },
  "acc.pay.incentiveDialog.description": {
    en: "{staff} — {amount} approved incentive.",
    fr: "{staff} — prime approuvée de {amount}.",
  },
  "acc.pay.toast.incentivePaid": { en: "Incentive paid", fr: "Prime payée" },
  "acc.pay.toast.incentivePaidDesc": {
    en: "{staff} — {amount} settled.",
    fr: "{staff} — {amount} réglée.",
  },
  "acc.pay.toast.incentivePayFailed": {
    en: "Incentive payment could not be recorded",
    fr: "Le paiement de la prime n'a pas pu être enregistré",
  },

  // =====================================================================
  // Staff advances
  // =====================================================================

  "acc.adv.title": { en: "Staff Advances", fr: "Avances au personnel" },
  "acc.adv.subtitle": {
    en: "Money advanced to staff and its recovery",
    fr: "Avances accordées au personnel et leur recouvrement",
  },
  "acc.adv.new": { en: "New advance", fr: "Nouvelle avance" },
  "acc.adv.list.title": { en: "Advances", fr: "Avances" },
  "acc.adv.summary.outstanding": { en: "Outstanding total", fr: "Reste à recouvrer" },
  "acc.adv.summary.active": { en: "Being recovered", fr: "En recouvrement" },
  "acc.adv.summary.pending": { en: "Awaiting approval", fr: "En attente d'approbation" },
  "acc.adv.card.issued": { en: "Issued", fr: "Accordée le" },
  "acc.adv.card.issuedOn": { en: "Issue date", fr: "Date d'octroi" },
  "acc.adv.card.outstanding": { en: "Outstanding", fr: "Reste à recouvrer" },
  "acc.adv.card.recovered": {
    en: "Recovered {recovered} of {amount}",
    fr: "Recouvré {recovered} sur {amount}",
  },
  "acc.adv.card.reason": { en: "Reason", fr: "Motif" },
  "acc.adv.card.repaymentPlan": { en: "Repayment plan", fr: "Plan de remboursement" },
  "acc.adv.card.recordedBy": { en: "Recorded by", fr: "Enregistrée par" },
  "acc.adv.action.approve": { en: "Approve", fr: "Approuver" },
  "acc.adv.action.disburse": { en: "Disburse", fr: "Décaisser" },
  "acc.adv.action.cancel": { en: "Cancel", fr: "Annuler" },
  "acc.adv.action.recover": { en: "Recover", fr: "Recouvrer" },
  "acc.adv.recoveries.title": { en: "Recoveries ({count})", fr: "Recouvrements ({count})" },
  "acc.adv.empty.title": { en: "No advances", fr: "Aucune avance" },
  "acc.adv.empty.desc": {
    en: "Advances granted to staff and their recovery progress appear here.",
    fr: "Les avances accordées au personnel et leur recouvrement apparaîtront ici.",
  },
  "acc.adv.dialog.title": { en: "New staff advance", fr: "Nouvelle avance au personnel" },
  "acc.adv.dialog.description": {
    en: "Advances require Management approval before disbursement and are recovered against salary or manually.",
    fr: "Les avances nécessitent l'approbation de la direction avant décaissement et sont recouvrées sur salaire ou manuellement.",
  },
  "acc.adv.dialog.selectStaff": { en: "Select staff", fr: "Sélectionner l'employé" },
  "acc.adv.dialog.planPlaceholder": {
    en: "e.g. 4 monthly deductions of 12 500 FCFA",
    fr: "ex. 4 retenues mensuelles de 12 500 FCFA",
  },
  "acc.adv.toast.selectStaff": { en: "Select a staff member", fr: "Sélectionnez un employé" },
  "acc.adv.toast.selectStaffDesc": {
    en: "The advance must be tied to a staff account.",
    fr: "L'avance doit être rattachée à un compte employé.",
  },
  "acc.adv.toast.amountTitle": { en: "Invalid amount", fr: "Montant invalide" },
  "acc.adv.toast.amountDesc": {
    en: "Enter a positive whole number in FCFA.",
    fr: "Saisissez un nombre entier positif en FCFA.",
  },
  "acc.adv.toast.dateTitle": { en: "Date required", fr: "Date requise" },
  "acc.adv.toast.dateDesc": {
    en: "Choose the issue date of the advance.",
    fr: "Choisissez la date d'octroi de l'avance.",
  },
  "acc.adv.toast.created": { en: "Advance recorded", fr: "Avance enregistrée" },
  "acc.adv.toast.createdDesc": {
    en: "{amount} — awaiting Management approval.",
    fr: "{amount} — en attente d'approbation de la direction.",
  },
  "acc.adv.toast.createFailed": {
    en: "Advance could not be recorded",
    fr: "L'avance n'a pas pu être enregistrée",
  },
  "acc.adv.toast.approve": { en: "Advance approved", fr: "Avance approuvée" },
  "acc.adv.toast.approvedDesc": {
    en: "{reference} can now be disbursed.",
    fr: "{reference} peut maintenant être décaissée.",
  },
  "acc.adv.toast.disburse": { en: "Advance disbursed", fr: "Avance décaissée" },
  "acc.adv.toast.disbursedDesc": {
    en: "{reference} has been handed to the staff member.",
    fr: "{reference} a été remise à l'employé.",
  },
  "acc.adv.toast.cancel": { en: "Advance cancelled", fr: "Avance annulée" },
  "acc.adv.toast.cancelledDesc": {
    en: "{reference} is cancelled and will not be recovered.",
    fr: "{reference} est annulée et ne sera pas recouvrée.",
  },
  "acc.adv.toast.actionFailed": {
    en: "Action could not be completed",
    fr: "L'action n'a pas pu être effectuée",
  },
  "acc.adv.confirm.approveTitle": { en: "Approve this advance?", fr: "Approuver cette avance ?" },
  "acc.adv.confirm.approveDesc": {
    en: "{staff} — {amount}. Approval enables the disbursement step.",
    fr: "{staff} — {amount}. L'approbation permet le décaissement.",
  },
  "acc.adv.confirm.disburseTitle": { en: "Disburse this advance?", fr: "Décaisser cette avance ?" },
  "acc.adv.confirm.disburseDesc": {
    en: "{staff} — {amount}. Confirm the money has been handed over; recovery then starts.",
    fr: "{staff} — {amount}. Confirmez que les fonds ont été remis ; le recouvrement démarre ensuite.",
  },
  "acc.adv.confirm.cancelTitle": { en: "Cancel this advance?", fr: "Annuler cette avance ?" },
  "acc.adv.confirm.cancelDesc": {
    en: "{reference} — cancelling is definitive and only possible before disbursement.",
    fr: "{reference} — l'annulation est définitive et possible seulement avant le décaissement.",
  },
  "acc.adv.confirm.proceed": { en: "Confirm", fr: "Confirmer" },
  "acc.adv.recoverDialog.title": { en: "Record a recovery", fr: "Enregistrer un recouvrement" },
  "acc.adv.recoverDialog.description": {
    en: "{staff} — outstanding {outstanding}. Recovered advances are not new expenses.",
    fr: "{staff} — reste à recouvrer {outstanding}. Les avances recouvrées ne sont pas de nouvelles dépenses.",
  },
  "acc.adv.recoverDialog.note": { en: "Note", fr: "Note" },
  "acc.adv.toast.recoveryAmount": { en: "Invalid amount", fr: "Montant invalide" },
  "acc.adv.toast.recoveryAmountDesc": {
    en: "Enter a positive whole number in FCFA.",
    fr: "Saisissez un nombre entier positif en FCFA.",
  },
  "acc.adv.toast.recoveryExceeds": {
    en: "Amount exceeds the outstanding balance",
    fr: "Le montant dépasse le reste à recouvrer",
  },
  "acc.adv.toast.recoveryExceedsDesc": {
    en: "Maximum remaining: {max}.",
    fr: "Reste maximum : {max}.",
  },
  "acc.adv.toast.recoveryRecorded": { en: "Recovery recorded", fr: "Recouvrement enregistré" },
  "acc.adv.toast.recoveryRecordedDesc": {
    en: "{staff} — {amount} recovered.",
    fr: "{staff} — {amount} recouvré.",
  },
  "acc.adv.toast.recoveryFailed": {
    en: "Recovery could not be recorded",
    fr: "Le recouvrement n'a pas pu être enregistré",
  },

  // =====================================================================
  // Suppliers & purchases
  // =====================================================================

  "acc.sup.title": { en: "Suppliers and Purchases", fr: "Fournisseurs et achats" },
  "acc.sup.subtitle": {
    en: "Material suppliers and purchase settlement tracking",
    fr: "Fournisseurs de matériaux et suivi du règlement des achats",
  },
  "acc.sup.tab.purchases": { en: "Purchases", fr: "Achats" },
  "acc.sup.tab.suppliers": { en: "Suppliers", fr: "Fournisseurs" },
  "acc.sup.newPurchase": { en: "New purchase", fr: "Nouvel achat" },
  "acc.sup.newSupplier": { en: "New supplier", fr: "Nouveau fournisseur" },
  "acc.sup.filter.supplier": { en: "Supplier", fr: "Fournisseur" },
  "acc.sup.summary.total": { en: "Purchases total", fr: "Total des achats" },
  "acc.sup.summary.paid": { en: "Paid to suppliers", fr: "Payé aux fournisseurs" },
  "acc.sup.summary.unpaid": { en: "Supplier balance", fr: "Solde fournisseurs" },
  "acc.sup.purchases.title": { en: "Purchase register", fr: "Registre des achats" },
  "acc.sup.purchases.paid": { en: "Paid", fr: "Payé" },
  "acc.sup.purchases.totalCost": { en: "Total cost", fr: "Coût total" },
  "acc.sup.purchases.recordPayment": { en: "Record payment", fr: "Enregistrer un règlement" },
  "acc.sup.purchases.items": { en: "Items ({count})", fr: "Articles ({count})" },
  "acc.sup.purchases.emptyTitle": { en: "No purchases", fr: "Aucun achat" },
  "acc.sup.purchases.emptyDesc": {
    en: "Material purchases from suppliers will appear here.",
    fr: "Les achats de matériaux auprès des fournisseurs apparaîtront ici.",
  },
  "acc.sup.purchases.emptyFiltered": {
    en: "No purchases match the current filters.",
    fr: "Aucun achat ne correspond aux filtres actuels.",
  },
  "acc.sup.purchaseDialog.title": { en: "New purchase", fr: "Nouvel achat" },
  "acc.sup.purchaseDialog.description": {
    en: "Line items are totalled server-side; attach the receipt if available.",
    fr: "Le total des articles est calculé côté serveur ; joignez le justificatif si disponible.",
  },
  "acc.sup.purchaseDialog.selectSupplier": { en: "Select supplier", fr: "Sélectionner le fournisseur" },
  "acc.sup.purchaseDialog.date": { en: "Purchase date", fr: "Date d'achat" },
  "acc.sup.purchaseDialog.descPlaceholder": {
    en: "e.g. Wax fabric for order ORD-0007",
    fr: "ex. Tissu wax pour la commande ORD-0007",
  },
  "acc.sup.purchaseDialog.items": { en: "Items", fr: "Articles" },
  "acc.sup.purchaseDialog.addItem": { en: "Add item", fr: "Ajouter un article" },
  "acc.sup.purchaseDialog.itemDesc": {
    en: "Item {index} description",
    fr: "Description de l'article {index}",
  },
  "acc.sup.purchaseDialog.itemDescPlaceholder": { en: "e.g. Wax fabric (6 yards)", fr: "ex. Tissu wax (6 yards)" },
  "acc.sup.purchaseDialog.itemQty": { en: "Item {index} quantity", fr: "Quantité de l'article {index}" },
  "acc.sup.purchaseDialog.itemPrice": { en: "Item {index} unit price", fr: "Prix unitaire de l'article {index}" },
  "acc.sup.purchaseDialog.removeItem": { en: "Remove item {index}", fr: "Retirer l'article {index}" },
  "acc.sup.purchaseDialog.total": { en: "Computed total", fr: "Total calculé" },
  "acc.sup.toast.supplierTitle": { en: "Select a supplier", fr: "Sélectionnez un fournisseur" },
  "acc.sup.toast.supplierDesc": {
    en: "Every purchase is made from a registered supplier.",
    fr: "Chaque achat est réalisé auprès d'un fournisseur enregistré.",
  },
  "acc.sup.toast.descriptionTitle": { en: "Description required", fr: "Description requise" },
  "acc.sup.toast.descriptionDesc": {
    en: "Describe the purchase in at least 2 characters.",
    fr: "Décrivez l'achat en au moins 2 caractères.",
  },
  "acc.sup.toast.dateTitle": { en: "Date required", fr: "Date requise" },
  "acc.sup.toast.dateDesc": {
    en: "Choose the purchase date.",
    fr: "Choisissez la date d'achat.",
  },
  "acc.sup.toast.itemsTitle": { en: "At least one valid item", fr: "Au moins un article valide" },
  "acc.sup.toast.itemsDesc": {
    en: "Each item needs a description, a positive quantity and a unit price.",
    fr: "Chaque article nécessite une description, une quantité positive et un prix unitaire.",
  },
  "acc.sup.toast.paidTitle": { en: "Invalid paid amount", fr: "Montant payé invalide" },
  "acc.sup.toast.paidDesc": {
    en: "Enter a positive whole number in FCFA (0 if unpaid).",
    fr: "Saisissez un nombre entier positif en FCFA (0 si non payé).",
  },
  "acc.sup.toast.purchaseCreated": { en: "Purchase recorded", fr: "Achat enregistré" },
  "acc.sup.toast.purchaseCreatedDesc": {
    en: "Computed total: {total}.",
    fr: "Total calculé : {total}.",
  },
  "acc.sup.toast.purchaseFailed": {
    en: "Purchase could not be recorded",
    fr: "L'achat n'a pas pu être enregistré",
  },
  "acc.sup.toast.paidExceeds": {
    en: "Paid amount exceeds the total cost",
    fr: "Le montant payé dépasse le coût total",
  },
  "acc.sup.toast.paidExceedsDesc": {
    en: "Maximum: {max}.",
    fr: "Maximum : {max}.",
  },
  "acc.sup.toast.paymentRecorded": { en: "Supplier payment recorded", fr: "Règlement enregistré" },
  "acc.sup.toast.paymentRecordedDesc": {
    en: "{reference} — {amount} paid to date.",
    fr: "{reference} — {amount} payés à ce jour.",
  },
  "acc.sup.toast.paymentFailed": {
    en: "Payment could not be recorded",
    fr: "Le règlement n'a pas pu être enregistré",
  },
  "acc.sup.payDialog.title": { en: "Record supplier payment", fr: "Enregistrer un règlement fournisseur" },
  "acc.sup.payDialog.description": {
    en: "{reference} — total {total}. Update the amount paid to date.",
    fr: "{reference} — total {total}. Mettez à jour le montant payé à ce jour.",
  },
  "acc.sup.payDialog.paidAmount": { en: "Paid amount (total)", fr: "Montant payé (total)" },
  "acc.sup.payDialog.paidHint": {
    en: "Total paid after this update — cannot exceed the purchase total.",
    fr: "Total payé après cette mise à jour — ne peut pas dépasser le total de l'achat.",
  },
  "acc.sup.suppliers.title": { en: "Suppliers", fr: "Fournisseurs" },
  "acc.sup.suppliers.phone": { en: "Phone", fr: "Téléphone" },
  "acc.sup.suppliers.email": { en: "Email", fr: "Email" },
  "acc.sup.suppliers.address": { en: "Address", fr: "Adresse" },
  "acc.sup.suppliers.purchases": { en: "Purchases", fr: "Achats" },
  "acc.sup.suppliers.totalValue": { en: "Total purchased", fr: "Total acheté" },
  "acc.sup.suppliers.toggleAria": {
    en: "Activate supplier {name}",
    fr: "Activer le fournisseur {name}",
  },
  "acc.sup.suppliers.emptyTitle": { en: "No suppliers", fr: "Aucun fournisseur" },
  "acc.sup.suppliers.emptyDesc": {
    en: "Register material suppliers to record purchases against them.",
    fr: "Enregistrez les fournisseurs de matériaux pour y enregistrer les achats.",
  },
  "acc.sup.dialog.newTitle": { en: "New supplier", fr: "Nouveau fournisseur" },
  "acc.sup.dialog.editTitle": { en: "Edit supplier", fr: "Modifier le fournisseur" },
  "acc.sup.dialog.description": {
    en: "Contact and materials supplied by this supplier.",
    fr: "Coordonnées et matériaux fournis par ce fournisseur.",
  },
  "acc.sup.dialog.name": { en: "Name", fr: "Nom" },
  "acc.sup.dialog.materials": { en: "Materials supplied", fr: "Matériaux fournis" },
  "acc.sup.toast.nameTitle": { en: "Name required", fr: "Nom requis" },
  "acc.sup.toast.nameDesc": {
    en: "Enter a name of at least 2 characters.",
    fr: "Saisissez un nom d'au moins 2 caractères.",
  },
  "acc.sup.toast.supplierCreated": { en: "Supplier created", fr: "Fournisseur créé" },
  "acc.sup.toast.supplierUpdated": { en: "Supplier updated", fr: "Fournisseur mis à jour" },
  "acc.sup.toast.supplierFailed": {
    en: "Supplier could not be saved",
    fr: "Le fournisseur n'a pas pu être enregistré",
  },
  "acc.sup.toast.activated": { en: "Supplier activated", fr: "Fournisseur activé" },
  "acc.sup.toast.deactivated": { en: "Supplier deactivated", fr: "Fournisseur désactivé" },
  "acc.sup.toast.toggleFailed": {
    en: "Supplier could not be updated",
    fr: "Le fournisseur n'a pas pu être mis à jour",
  },
  "acc.sup.quick.new": { en: "New supplier", fr: "Nouveau fournisseur" },
  "acc.sup.quick.title": { en: "Quick supplier", fr: "Fournisseur express" },
  "acc.sup.quick.description": {
    en: "Create the supplier now — it will be selected for this purchase.",
    fr: "Créez le fournisseur maintenant — il sera sélectionné pour cet achat.",
  },

  // =====================================================================
  // Financial reports
  // =====================================================================

  "acc.rep.title": { en: "Financial Reports", fr: "Rapports financiers" },
  "acc.rep.subtitle": {
    en: "Generate, export and print period reports",
    fr: "Générer, exporter et imprimer les rapports de période",
  },
  "acc.rep.type": { en: "Report", fr: "Rapport" },
  "acc.rep.generate": { en: "Generate", fr: "Générer" },
  "acc.rep.generating": { en: "Generating…", fr: "Génération…" },
  "acc.rep.generatedFor": { en: "Generated for {from} → {to}", fr: "Généré pour le {from} → {to}" },
  "acc.rep.rowCount": { en: "{count} row(s)", fr: "{count} ligne(s)" },
  "acc.rep.exportCsv": { en: "Export CSV", fr: "Exporter CSV" },
  "acc.rep.print": { en: "Print", fr: "Imprimer" },
  "acc.rep.total": { en: "Total", fr: "Total" },
  "acc.rep.loadError": { en: "Report could not be generated", fr: "Le rapport n'a pas pu être généré" },
  "acc.rep.loadErrorFallback": {
    en: "The report could not be generated.",
    fr: "Le rapport n'a pas pu être généré.",
  },
  "acc.rep.missingResult": {
    en: "The server returned an empty report.",
    fr: "Le serveur a renvoyé un rapport vide.",
  },
  "acc.rep.placeholder.title": { en: "No report generated yet", fr: "Aucun rapport généré" },
  "acc.rep.placeholder.desc": {
    en: "Pick a report type and date range, then generate.",
    fr: "Choisissez un type de rapport et une période, puis générez.",
  },
  "acc.rep.empty.title": { en: "Nothing to report", fr: "Rien à signaler" },
  "acc.rep.empty.desc": {
    en: "No activity was recorded for this report and period.",
    fr: "Aucune activité enregistrée pour ce rapport sur cette période.",
  },

  // --- Report titles (13 types) -----------------------------------------------

  "acc.report.daily.title": { en: "Daily cash movement", fr: "Mouvement de trésorerie journalier" },
  "acc.report.monthly.title": { en: "Monthly summary", fr: "Synthèse mensuelle" },
  "acc.report.annual.title": { en: "Annual summary", fr: "Synthèse annuelle" },
  "acc.report.expenseCategories.title": { en: "Expenses by category", fr: "Dépenses par catégorie" },
  "acc.report.transport.title": { en: "Transport & logistics expenses", fr: "Dépenses de transport et logistique" },

  // --- Report column labels — keys sent by the API (acc.report.colXxx) -------------

  "acc.report.colDate": { en: "Date", fr: "Date" },
  "acc.report.colMonth": { en: "Month", fr: "Mois" },
  "acc.report.colPeriod": { en: "Period", fr: "Période" },
  "acc.report.colReference": { en: "Reference", fr: "Référence" },
  "acc.report.colOrder": { en: "Order", fr: "Commande" },
  "acc.report.colCustomer": { en: "Customer", fr: "Client" },
  "acc.report.colStaff": { en: "Staff", fr: "Employé" },
  "acc.report.colStaffCount": { en: "Staff count", fr: "Nombre d'employés" },
  "acc.report.colSupplier": { en: "Supplier", fr: "Fournisseur" },
  "acc.report.colCategory": { en: "Category", fr: "Catégorie" },
  "acc.report.colGroup": { en: "Group", fr: "Groupe" },
  "acc.report.colDescription": { en: "Description", fr: "Description" },
  "acc.report.colPayee": { en: "Payee", fr: "Bénéficiaire" },
  "acc.report.colMethod": { en: "Method", fr: "Mode" },
  "acc.report.colStatus": { en: "Status", fr: "Statut" },
  "acc.report.colDateIssued": { en: "Date issued", fr: "Date d'octroi" },
  "acc.report.colSince": { en: "Unpaid since", fr: "Impayé depuis" },
  "acc.report.colQuantity": { en: "Quantity", fr: "Quantité" },
  "acc.report.colRevenue": { en: "Revenue", fr: "Revenu" },
  "acc.report.colPayments": { en: "Payments", fr: "Paiements" },
  "acc.report.colExpenses": { en: "Expenses", fr: "Dépenses" },
  "acc.report.colNet": { en: "Net", fr: "Net" },
  "acc.report.colNetOperating": { en: "Net operating", fr: "Résultat net d'exploitation" },
  "acc.report.colSalaries": { en: "Salaries", fr: "Salaires" },
  "acc.report.colBase": { en: "Base", fr: "Base" },
  "acc.report.colAllowances": { en: "Allowances", fr: "Indemnités" },
  "acc.report.colBonuses": { en: "Bonuses", fr: "Primes" },
  "acc.report.colDeductions": { en: "Deductions", fr: "Retenues" },
  "acc.report.colAdvancesRecovered": { en: "Advances recovered", fr: "Avances recouvrées" },
  "acc.report.colNetPay": { en: "Net pay", fr: "Net à payer" },
  "acc.report.colPaid": { en: "Paid", fr: "Payé" },
  "acc.report.colPaidTotal": { en: "Paid total", fr: "Total payé" },
  "acc.report.colOutstanding": { en: "Outstanding", fr: "Reste à payer" },
  "acc.report.colAmount": { en: "Amount", fr: "Montant" },
  "acc.report.colCount": { en: "Count", fr: "Nombre" },
  "acc.report.colRecoveredAmount": { en: "Recovered", fr: "Recouvré" },
  "acc.report.colOrderValue": { en: "Order value", fr: "Valeur de la commande" },
  "acc.report.colMaterials": { en: "Materials", fr: "Matériaux" },
  "acc.report.colTransport": { en: "Transport", fr: "Transport" },
  "acc.report.colOther": { en: "Other", fr: "Autres" },
  "acc.report.colLabour": { en: "Labour", fr: "Main-d'œuvre" },
  "acc.report.colTotalCost": { en: "Total cost", fr: "Coût total" },
  "acc.report.colGrossContribution": { en: "Gross contribution", fr: "Contribution brute" },
  "acc.report.colMargin": { en: "Margin", fr: "Marge" },

  "acc.report.materialPurchases.title": { en: "Material purchases", fr: "Achats de matériaux" },
  "acc.report.payrollMonthly.title": { en: "Payroll by month", fr: "Paie par mois" },
  "acc.report.outstandingSalaries.title": { en: "Outstanding salaries", fr: "Salaires restant à payer" },
  "acc.report.staffAdvances.title": { en: "Staff advances", fr: "Avances au personnel" },
  "acc.report.paymentHistory.title": { en: "Customer payment history", fr: "Historique des paiements clients" },
  "acc.report.outstandingBalances.title": { en: "Outstanding order balances", fr: "Soldes des commandes" },
  "acc.report.orderProfitability.title": { en: "Order profitability", fr: "Rentabilité des commandes" },
  "acc.report.operatingPerformance.title": { en: "Operating performance", fr: "Performance d'exploitation" },

  // --- Report column labels (all 13 column sets) -------------------------------
  // Column headers are translated via t(labelKey); unknown keys fall back to a
  // humanized label client-side, so this list covers the expected column sets.

  "acc.report.col.date": { en: "Date", fr: "Date" },
  "acc.report.col.day": { en: "Day", fr: "Jour" },
  "acc.report.col.month": { en: "Month", fr: "Mois" },
  "acc.report.col.year": { en: "Year", fr: "Année" },
  "acc.report.col.period": { en: "Period", fr: "Période" },
  "acc.report.col.reference": { en: "Reference", fr: "Référence" },
  "acc.report.col.order": { en: "Order", fr: "Commande" },
  "acc.report.col.orderNumber": { en: "Order number", fr: "Numéro de commande" },
  "acc.report.col.customer": { en: "Customer", fr: "Client" },
  "acc.report.col.staff": { en: "Staff", fr: "Employé" },
  "acc.report.col.supplier": { en: "Supplier", fr: "Fournisseur" },
  "acc.report.col.category": { en: "Category", fr: "Catégorie" },
  "acc.report.col.group": { en: "Group", fr: "Groupe" },
  "acc.report.col.description": { en: "Description", fr: "Description" },
  "acc.report.col.payee": { en: "Payee", fr: "Bénéficiaire" },
  "acc.report.col.method": { en: "Method", fr: "Mode" },
  "acc.report.col.paymentMethod": { en: "Payment method", fr: "Mode de paiement" },
  "acc.report.col.paymentDate": { en: "Payment date", fr: "Date de paiement" },
  "acc.report.col.status": { en: "Status", fr: "Statut" },
  "acc.report.col.quantity": { en: "Quantity", fr: "Quantité" },
  "acc.report.col.unitPrice": { en: "Unit price", fr: "Prix unitaire" },
  "acc.report.col.lineTotal": { en: "Line total", fr: "Total ligne" },
  "acc.report.col.totalCost": { en: "Total cost", fr: "Coût total" },
  "acc.report.col.amount": { en: "Amount", fr: "Montant" },
  "acc.report.col.paidAmount": { en: "Paid amount", fr: "Montant payé" },
  "acc.report.col.balance": { en: "Balance", fr: "Solde" },
  "acc.report.col.outstanding": { en: "Outstanding", fr: "Reste à payer" },
  "acc.report.col.revenue": { en: "Revenue", fr: "Revenu" },
  "acc.report.col.paymentsReceived": { en: "Payments received", fr: "Paiements reçus" },
  "acc.report.col.orderValue": { en: "Order value", fr: "Valeur de la commande" },
  "acc.report.col.expenses": { en: "Expenses", fr: "Dépenses" },
  "acc.report.col.materialCosts": { en: "Material costs", fr: "Coût des matériaux" },
  "acc.report.col.transportCosts": { en: "Transport costs", fr: "Coût du transport" },
  "acc.report.col.purchaseCosts": { en: "Purchase costs", fr: "Coût des achats" },
  "acc.report.col.otherExpenses": { en: "Other expenses", fr: "Autres dépenses" },
  "acc.report.col.labourCosts": { en: "Labour costs", fr: "Coût de la main-d'œuvre" },
  "acc.report.col.totalProductionCost": { en: "Total production cost", fr: "Coût total de production" },
  "acc.report.col.grossContribution": { en: "Gross contribution", fr: "Contribution brute" },
  "acc.report.col.margin": { en: "Margin", fr: "Marge" },
  "acc.report.col.marginPercent": { en: "Margin %", fr: "Marge %" },
  "acc.report.col.netPay": { en: "Net pay", fr: "Net à payer" },
  "acc.report.col.baseSalary": { en: "Base salary", fr: "Salaire de base" },
  "acc.report.col.allowances": { en: "Allowances", fr: "Indemnités" },
  "acc.report.col.deductions": { en: "Deductions", fr: "Retenues" },
  "acc.report.col.bonuses": { en: "Bonuses", fr: "Primes" },
  "acc.report.col.advancesRecovered": { en: "Advances recovered", fr: "Avances recouvrées" },
  "acc.report.col.recoveredAmount": { en: "Recovered amount", fr: "Montant recouvré" },
  "acc.report.col.issued": { en: "Issued", fr: "Octroyée" },
  "acc.report.col.recovered": { en: "Recovered", fr: "Recouvré" },
  "acc.report.col.count": { en: "Count", fr: "Nombre" },
  "acc.report.col.ordersCount": { en: "Orders", fr: "Commandes" },
  "acc.report.col.paymentCount": { en: "Payments", fr: "Paiements" },
  "acc.report.col.lineCount": { en: "Lines", fr: "Lignes" },
  "acc.report.col.incentiveAmount": { en: "Incentive amount", fr: "Montant de prime" },
  "acc.report.col.approvedAmount": { en: "Approved amount", fr: "Montant approuvé" },
  "acc.report.col.paid": { en: "Paid", fr: "Payé" },
  "acc.report.col.unpaid": { en: "Unpaid", fr: "Non payé" },
  "acc.report.col.total": { en: "Total", fr: "Total" },
  "acc.report.col.net": { en: "Net", fr: "Net" },
};

export default entries;
