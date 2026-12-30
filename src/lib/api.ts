import axios from "axios";
import { showToast } from "@/lib/feedback";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("het_token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    if (res.config?.method === "delete" && typeof window !== "undefined") {
      showToast(res.data?.message || "Deleted successfully", "success");
    }
    return res;
  },
  (err) => {
    if (err.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("het_token");
      localStorage.removeItem("het_user");
      window.location.href = "/login";
    }
    if (err.config?.method === "delete" && err.response?.status !== 401 && typeof window !== "undefined") {
      showToast(err.response?.data?.error || "Delete failed", "error");
    }
    return Promise.reject(err);
  }
);

// ── Auth ─────────────────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) =>
    api.post("/api/auth/login", { email, password }),
  me: () => api.get("/api/auth/me"),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post("/api/auth/change-password", { currentPassword, newPassword }),
};

// ── Dashboard ────────────────────────────────────────────────────────
export const dashboardApi = {
  getSummary: () => api.get("/api/accounts/dashboard-summary"),
};

// ── Projects ─────────────────────────────────────────────────────────
export const projectsApi = {
  getAll: (params?: Record<string, string>) =>
    api.get("/api/projects", { params }),
  getById: (id: string) => api.get(`/api/projects/${id}`),
  create: (data: unknown) => api.post("/api/projects", data),
  update: (id: string, data: unknown) => api.put(`/api/projects/${id}`, data),
  delete: (id: string) => api.delete(`/api/projects/${id}`),
  getBOQ: (projectId: string) => api.get(`/api/projects/${projectId}/boq`),
  createBOQ: (projectId: string, data: unknown) => api.post(`/api/projects/${projectId}/boq`, data),
  getTasks: (projectId: string) => api.get(`/api/projects/${projectId}/tasks`),
  createTask: (projectId: string, data: unknown) => api.post(`/api/projects/${projectId}/tasks`, data),
  updateTask: (projectId: string, taskId: string, data: unknown) => api.patch(`/api/projects/${projectId}/tasks/${taskId}`, data),
  getProgress: (projectId: string) => api.get(`/api/projects/${projectId}/progress`),
  createProgress: (projectId: string, data: unknown) => api.post(`/api/projects/${projectId}/progress`, data),
  updateBOQ: (itemId: string, data: unknown) => api.put(`/api/projects/boq/${itemId}`, data),
  deleteBOQItem: (itemId: string) => api.delete(`/api/projects/boq/${itemId}`),
  deleteTask: (projectId: string, taskId: string) => api.delete(`/api/projects/${projectId}/tasks/${taskId}`),
  deleteProgress: (projectId: string, logId: string) => api.delete(`/api/projects/${projectId}/progress/${logId}`),
  getQuotations: () => api.get("/api/projects/quotations/all"),
  createQuotation: (data: unknown) => api.post("/api/projects/quotations", data),
  updateQuotation: (id: string, data: unknown) => api.put(`/api/projects/quotations/${id}`, data),
  deleteQuotation: (id: string) => api.delete(`/api/projects/quotations/${id}`),
  getWorkOrders: () => api.get("/api/projects/work-orders/all"),
  createWorkOrder: (data: unknown) => api.post("/api/projects/work-orders", data),
  updateWorkOrder: (id: string, data: unknown) => api.put(`/api/projects/work-orders/${id}`, data),
  deleteWorkOrder: (id: string) => api.delete(`/api/projects/work-orders/${id}`),
};

// ── Workers ──────────────────────────────────────────────────────────
export const workersApi = {
  getAll: () => api.get("/api/workers"),
  create: (data: unknown) => api.post("/api/workers", data),
  update: (id: string, data: unknown) => api.put(`/api/workers/${id}`, data),
  delete: (id: string) => api.delete(`/api/workers/${id}`),
  attendance: (id: string, data: unknown) =>
    api.post(`/api/workers/${id}/attendance`, data),
};

// ── Contractors ──────────────────────────────────────────────────────
export const contractorsApi = {
  getAll: () => api.get("/api/contractors"),
  create: (data: unknown) => api.post("/api/contractors", data),
  update: (id: string, data: unknown) =>
    api.put(`/api/contractors/${id}`, data),
  delete: (id: string) => api.delete(`/api/contractors/${id}`),
  assign: (id: string, data: unknown) =>
    api.post(`/api/contractors/${id}/assign`, data),
  pay: (assignmentId: string, amount: number) =>
    api.post(`/api/contractors/assignments/${assignmentId}/pay`, { amount }),
};

// ── Bills ────────────────────────────────────────────────────────────
export const billsApi = {
  getAll: (params?: Record<string, string>) =>
    api.get("/api/bills", { params }),
  create: (data: unknown) => api.post("/api/bills", data),
  updateStatus: (id: string, status: string) =>
    api.patch(`/api/bills/${id}/status`, { status }),
  delete: (id: string) => api.delete(`/api/bills/${id}`),
};

// ── Inventory ────────────────────────────────────────────────────────
export const inventoryApi = {
  getProducts: (params?: Record<string, string>) =>
    api.get("/api/inventory/products", { params }),
  createProduct: (data: unknown) => api.post("/api/inventory/products", data),
  updateProduct: (id: string, data: unknown) =>
    api.put(`/api/inventory/products/${id}`, data),
  deleteProduct: (id: string) => api.delete(`/api/inventory/products/${id}`),
  sendProductOrderEmail: (id: string, data: { type: "order" | "cancel"; to: string; subject: string; message: string }) =>
    api.post(`/api/inventory/products/${id}/order-email`, data),
  adjustStock: (id: string, data: unknown) =>
    api.post(`/api/inventory/products/${id}/adjustment`, data),
  getSuppliers: () => api.get("/api/inventory/suppliers"),
  createSupplier: (data: unknown) =>
    api.post("/api/inventory/suppliers", data),
  getRequisitions: (params?: Record<string, string>) =>
    api.get("/api/inventory/requisitions", { params }),
  createRequisition: (data: unknown) =>
    api.post("/api/inventory/requisitions", data),
  updateRequisitionStatus: (id: string, status: string) =>
    api.patch(`/api/inventory/requisitions/${id}/status`, { status }),
  getRFQs: () => api.get("/api/inventory/rfqs"),
  createRFQ: (data: unknown) => api.post("/api/inventory/rfqs", data),
  updateRFQ: (id: string, data: unknown) => api.put(`/api/inventory/rfqs/${id}`, data),
  getRFQComparison: (params?: Record<string, string>) => api.get("/api/inventory/rfqs/comparison", { params }),
  selectRFQ: (id: string) => api.patch(`/api/inventory/rfqs/${id}/select`),
  getPurchaseOrders: () => api.get("/api/inventory/purchase-orders"),
  createPurchaseOrder: (data: unknown) =>
    api.post("/api/inventory/purchase-orders", data),
  updatePurchaseOrderStatus: (id: string, status: string) =>
    api.patch(`/api/inventory/purchase-orders/${id}/status`, { status }),
  getGRNs: () => api.get("/api/inventory/grns"),
  createGRN: (data: unknown) => api.post("/api/inventory/grns", data),
  getAdjustments: () => api.get("/api/inventory/adjustments"),
  deleteRequisition: (id: string) => api.delete(`/api/inventory/requisitions/${id}`),
  deleteRFQ: (id: string) => api.delete(`/api/inventory/rfqs/${id}`),
  deletePurchaseOrder: (id: string) => api.delete(`/api/inventory/purchase-orders/${id}`),
  deleteAdjustment: (id: string) => api.delete(`/api/inventory/adjustments/${id}`),
  deleteGRN: (id: string) => api.delete(`/api/inventory/grns/${id}`),
};

// ── Accounts ─────────────────────────────────────────────────────────
export const accountsApi = {
  getChart: () => api.get("/api/accounts/chart"),
  createAccount: (data: unknown) => api.post("/api/accounts/chart", data),
  getVouchers: (params?: Record<string, string>) =>
    api.get("/api/accounts/vouchers", { params }),
  createVoucher: (data: unknown) => api.post("/api/accounts/vouchers", data),
  updateVoucher: (id: string, data: unknown) =>
    api.put(`/api/accounts/vouchers/${id}`, data),
  approveVoucher: (id: string) =>
    api.patch(`/api/accounts/vouchers/${id}/approve`),
  getLedger: (params?: Record<string, string>) =>
    api.get("/api/accounts/ledger", { params }),
  getInstallments: () => api.get("/api/accounts/installments"),
  createInstallment: (data: unknown) =>
    api.post("/api/accounts/installments", data),
  payInstallment: (id: string, data: unknown) =>
    api.post(`/api/accounts/installments/${id}/pay`, data),
  getBankAccounts: () => api.get("/api/accounts/bank-accounts"),
  createBankAccount: (data: unknown) => api.post("/api/accounts/bank-accounts", data),
  createBankTransaction: (data: unknown) => api.post("/api/accounts/bank-transactions", data),
  createAccountBookEntry: (data: unknown) => api.post("/api/accounts/account-book/entries", data),
  getAccountBookMovements: (projectId?: string) => api.get("/api/accounts/account-book/movements", { params: { projectId } }),
  getAccountBookRecords: (projectId?: string) => api.get("/api/accounts/account-book/records", { params: { projectId } }),
  getCashBook: (params?: Record<string, string>) => api.get("/api/accounts/cash-book", { params }),
  getBankReconciliations: () => api.get("/api/accounts/bank-reconciliations"),
  createBankReconciliation: (data: unknown) => api.post("/api/accounts/bank-reconciliations", data),
  updateBankReconciliation: (id: string, data: unknown) => api.put(`/api/accounts/bank-reconciliations/${id}`, data),
  deleteBankReconciliation: (id: string) => api.delete(`/api/accounts/bank-reconciliations/${id}`),
  scheduleCheques: (id: string, data: unknown) => api.post("/api/accounts/installments/" + id + "/cheques", data),
  changeInstallmentCheque: (id: string, data: unknown) => api.patch("/api/accounts/cheques/" + id + "/installment", data),
  getCheques: () => api.get("/api/accounts/cheques"),
  createCheque: (data: unknown) => api.post("/api/accounts/cheques", data),
  updateCheque: (id: string, data: unknown) => api.put(`/api/accounts/cheques/${id}`, data),
  deleteCheque: (id: string) => api.delete(`/api/accounts/cheques/${id}`),
  getProfitLoss: (params?: Record<string, string>) =>
    api.get("/api/accounts/profit-loss", { params }),
  getDashboardSummary: () => api.get("/api/accounts/dashboard-summary"),
  getSalesForecast: (params?: Record<string, string>) =>
    api.get("/api/accounts/sales-forecast", { params }),
  getBalanceSheet: () => api.get("/api/accounts/balance-sheet"),
  getCashFlow: () => api.get("/api/accounts/cash-flow"),
  getTrialBalance: () => api.get("/api/accounts/trial-balance"),
  getDayBook: (params?: Record<string, string>) => api.get("/api/accounts/day-book", { params }),
  getReceivePaymentSummary: () => api.get("/api/accounts/receive-payment-summary"),
  getApprovalLogs: (params?: Record<string, string>) => api.get("/api/accounts/approval-logs", { params }),
  getPendingApprovals: () => api.get("/api/accounts/pending-approvals"),
  updateAccount: (id: string, data: unknown) => api.put(`/api/accounts/chart/${id}`, data),
  deleteAccount: (id: string) => api.delete(`/api/accounts/chart/${id}`),
  deleteVoucher: (id: string) => api.delete(`/api/accounts/vouchers/${id}`),
  deleteInstallment: (id: string) => api.delete(`/api/accounts/installments/${id}`),
  deleteBankTransaction: (id: string) => api.delete(`/api/accounts/bank-transactions/${id}`),
};

// Operations
export const operationsApi = {
  getBilling: () => api.get("/api/operations/billing"),
  createBilling: (data: unknown) => api.post("/api/operations/billing", data),
  updateBilling: (id: string, data: unknown) => api.put(`/api/operations/billing/${id}`, data),
  updateBillingStatus: (id: string, data: unknown) => api.patch(`/api/operations/billing/${id}/status`, data),
  deleteBilling: (id: string) => api.delete(`/api/operations/billing/${id}`),
  getAssets: () => api.get("/api/operations/assets"),
  createAsset: (data: unknown) => api.post("/api/operations/assets", data),
  updateAsset: (id: string, data: unknown) => api.put(`/api/operations/assets/${id}`, data),
  deleteAsset: (id: string) => api.delete(`/api/operations/assets/${id}`),
  getAssetMaintenance: () => api.get("/api/operations/asset-maintenance"),
  createAssetMaintenance: (data: unknown) => api.post("/api/operations/asset-maintenance", data),
  updateAssetMaintenance: (id: string, data: unknown) => api.put(`/api/operations/asset-maintenance/${id}`, data),
  deleteAssetMaintenance: (id: string) => api.delete(`/api/operations/asset-maintenance/${id}`),
  getDepreciationSummary: () => api.get("/api/operations/assets/depreciation-summary"),
  getApprovalLayers: () => api.get("/api/operations/approval-layers"),
  createApprovalLayer: (data: unknown) => api.post("/api/operations/approval-layers", data),
  updateApprovalLayer: (id: string, data: unknown) => api.put(`/api/operations/approval-layers/${id}`, data),
  deleteApprovalLayer: (id: string) => api.delete(`/api/operations/approval-layers/${id}`),
};

export const settingsApi = {
  getSystem: () => api.get("/api/settings/system"),
  saveSystem: (data: unknown) => api.put("/api/settings/system", data),
};

// ── Users ────────────────────────────────────────────────────────────
export const usersApi = {
  getAll: () => api.get("/api/users"),
  create: (data: unknown) => api.post("/api/users", data),
  update: (id: string, data: unknown) => api.put(`/api/users/${id}`, data),
  delete: (id: string) => api.delete(`/api/users/${id}`),
  toggleStatus: (id: string, isActive: boolean) =>
    api.patch(`/api/users/${id}/status`, { isActive }),
  getRoles: () => api.get("/api/users/roles"),
};

// ── Real Estate ─────────────────────────────────────────────────────
export const realEstateApi = {
  getSummary: () => api.get("/api/real-estate/summary"),
  collectSale: (id: string, data: unknown) => api.post(`/api/real-estate/sales/${id}/collect`, data),
  getCollectionReport: () => api.get("/api/real-estate/collection-report"),
  getAgingReport: () => api.get("/api/real-estate/aging-report"),
  getBlocks: () => api.get("/api/real-estate/blocks"),
  createBlock: (data: unknown) => api.post("/api/real-estate/blocks", data),
  updateBlock: (id: string, data: unknown) => api.put(`/api/real-estate/blocks/${id}`, data),
  deleteBlock: (id: string) => api.delete(`/api/real-estate/blocks/${id}`),
  getRoads: () => api.get("/api/real-estate/roads"),
  createRoad: (data: unknown) => api.post("/api/real-estate/roads", data),
  updateRoad: (id: string, data: unknown) => api.put(`/api/real-estate/roads/${id}`, data),
  deleteRoad: (id: string) => api.delete(`/api/real-estate/roads/${id}`),
  getUnits: (params?: Record<string, string>) => api.get("/api/real-estate/units", { params }),
  createUnit: (data: unknown) => api.post("/api/real-estate/units", data),
  updateUnit: (id: string, data: unknown) => api.put(`/api/real-estate/units/${id}`, data),
  deleteUnit: (id: string) => api.delete(`/api/real-estate/units/${id}`),
  getUnit: (id: string) => api.get(`/api/real-estate/units/${id}`),
  updateUnitStatus: (id: string, status: string) => api.patch(`/api/real-estate/units/${id}/status`, { status }),
  getOverdueInstallments: () => api.get("/api/real-estate/overdue-installments"),
  getBookings: () => api.get("/api/real-estate/bookings"),
  createBooking: (data: unknown) => api.post("/api/real-estate/bookings", data),
  updateBooking: (id: string, data: unknown) => api.put(`/api/real-estate/bookings/${id}`, data),
  deleteBooking: (id: string) => api.delete(`/api/real-estate/bookings/${id}`),
  cancelBooking: (id: string, data: unknown) => api.post(`/api/real-estate/bookings/${id}/cancel`, data),
  getSales: () => api.get("/api/real-estate/sales"),
  createSale: (data: unknown) => api.post("/api/real-estate/sales", data),
  updateSale: (id: string, data: unknown) => api.put(`/api/real-estate/sales/${id}`, data),
  deleteSale: (id: string) => api.delete(`/api/real-estate/sales/${id}`),
  updateSalePlan: (id: string, data: unknown) => api.put(`/api/real-estate/sales/${id}/installment-plan`, data),
  createSaleInstallmentPlan: (id: string, data: unknown) => api.post(`/api/real-estate/sales/${id}/installment-plan`, data),
  getSaleInstallmentPlan: (id: string) => api.get(`/api/real-estate/sales/${id}/installment-plan`),
  // Project hub (2026-12-24): one call for flats/customers/installments/materials
  getProjectHub: (projectId: string) => api.get(`/api/real-estate/project-hub/${projectId}`, { params: { _t: Date.now() } }),
  seedDemo: (projectId?: string) => api.post("/api/real-estate/seed-demo", projectId ? { projectId } : {}),
  getMaterialChoices: (params?: Record<string, string>) => api.get("/api/real-estate/material-choices", { params }),
  createMaterialChoice: (data: unknown) => api.post("/api/real-estate/material-choices", data),
  updateMaterialChoice: (id: string, data: unknown) => api.put(`/api/real-estate/material-choices/${id}`, data),
  deleteMaterialChoice: (id: string) => api.delete(`/api/real-estate/material-choices/${id}`),
};

// ── Investment ────────────────────────────────────────────────────────
export const investmentApi = {
  getInvestors: () => api.get("/api/investment/investors"),
  createInvestor: (data: unknown) => api.post("/api/investment/investors", data),
  updateInvestor: (id: string, data: unknown) => api.put(`/api/investment/investors/${id}`, data),
  deleteInvestor: (id: string) => api.delete(`/api/investment/investors/${id}`),
  getInvestments: () => api.get("/api/investment/investments"),
  createInvestment: (data: unknown) => api.post("/api/investment/investments", data),
  updateInvestment: (id: string, data: unknown) => api.put(`/api/investment/investments/${id}`, data),
  deleteInvestment: (id: string) => api.delete(`/api/investment/investments/${id}`),
};

// ── Share Project ─────────────────────────────────────────────────────
export const shareProjectApi = {
  getAssignments: () => api.get("/api/share-project/assignments"),
  createAssignment: (data: unknown) => api.post("/api/share-project/assignments", data),
  updateAssignment: (id: string, data: unknown) => api.put(`/api/share-project/assignments/${id}`, data),
  deleteAssignment: (id: string) => api.delete(`/api/share-project/assignments/${id}`),
  getConfigs: () => api.get("/api/share-project/configs"),
  createConfig: (data: unknown) => api.post("/api/share-project/configs", data),
  updateConfig: (id: string, data: unknown) => api.put(`/api/share-project/configs/${id}`, data),
  deleteConfig: (id: string) => api.delete(`/api/share-project/configs/${id}`),
};

// ── Documents ─────────────────────────────────────────────────────────
export const documentsApi = {
  getAll: (projectId?: string) => api.get("/api/documents", { params: projectId ? { projectId } : {} }),
  create: (data: unknown) => api.post("/api/documents", data),
  update: (id: string, data: unknown) => api.put(`/api/documents/${id}`, data),
  delete: (id: string) => api.delete(`/api/documents/${id}`),
};

// ── Sites ─────────────────────────────────────────────────────────────
export const sitesApi = {
  getAll: (projectId?: string) => api.get("/api/sites", { params: projectId ? { projectId } : {} }),
  create: (data: unknown) => api.post("/api/sites", data),
  update: (id: string, data: unknown) => api.put(`/api/sites/${id}`, data),
  delete: (id: string) => api.delete(`/api/sites/${id}`),
};

// ── Gantt ─────────────────────────────────────────────────────────────
export const ganttApi = {
  getAll: (projectId?: string) => api.get("/api/gantt", { params: projectId ? { projectId } : {} }),
  create: (data: unknown) => api.post("/api/gantt", data),
  update: (id: string, data: unknown) => api.put(`/api/gantt/${id}`, data),
  delete: (id: string) => api.delete(`/api/gantt/${id}`),
};

export const designApi = {
  getConsultants: () => api.get("/api/design/consultants"),
  createConsultant: (data: unknown) => api.post("/api/design/consultants", data),
  updateConsultant: (id: string, data: unknown) => api.put(`/api/design/consultants/${id}`, data),
  deleteConsultant: (id: string) => api.delete(`/api/design/consultants/${id}`),
  uploadDocument: (data: FormData) => api.post("/api/design/upload", data, { headers: { "Content-Type": "multipart/form-data" } }),
  getRecords: (params?: Record<string, string>) => api.get("/api/design/records", { params }),
  createRecord: (data: unknown) => api.post("/api/design/records", data),
  updateRecord: (id: string, data: unknown) => api.put(`/api/design/records/${id}`, data),
  deleteRecord: (id: string) => api.delete(`/api/design/records/${id}`),
};

export const reportsApi = {
  exportCsv: (type: string) => api.get(`/api/reports/export/${type}`, { responseType: "blob" }),
  getOperational: () => api.get("/api/reports/operational"),
  getBudgetUtilization: (projectId?: string) =>
    api.get("/api/reports/budget-utilization", { params: projectId ? { projectId } : undefined }),
};

export const adminApi = {
  getPermissionCatalog: () => api.get("/api/admin/permissions/catalog"),
  getRoles: () => api.get("/api/admin/roles"),
  createRole: (data: unknown) => api.post("/api/admin/roles", data),
  updateRole: (id: string, data: unknown) => api.put(`/api/admin/roles/${id}`, data),
  getActivity: () => api.get("/api/admin/activity"),
};

export const mastersApi = {
  list: (masterKey: string) => api.get(`/api/masters/${masterKey}`),
  create: (masterKey: string, data: unknown) => api.post(`/api/masters/${masterKey}`, data),
  update: (masterKey: string, id: string, data: unknown) => api.put(`/api/masters/${masterKey}/${id}`, data),
  remove: (masterKey: string, id: string) => api.delete(`/api/masters/${masterKey}/${id}`),
  getCompanyProfile: () => api.get("/api/masters/company-profile"),
  saveCompanyProfile: (data: unknown) => api.put("/api/masters/company-profile", data),
  getCustomerAccounts: () => api.get("/api/masters/account-summaries/customers"),
  getSupplierAccounts: () => api.get("/api/masters/account-summaries/suppliers"),
};

// ── Directories & Project Overview (2026-12-22) ─────────────────────
export const directoriesApi = {
  getAll: () => api.get("/api/directories", { params: { _t: Date.now() } }),
  getParties: (projectId?: string) => api.get("/api/directories/project-parties", { params: projectId ? { projectId } : undefined }),
  createParty: (data: unknown) => api.post("/api/directories/project-parties", data),
  updateParty: (id: string, data: unknown) => api.put(`/api/directories/project-parties/${id}`, data),
  deleteParty: (id: string) => api.delete(`/api/directories/project-parties/${id}`),
  getProjectOverview: (projectId: string) => api.get(`/api/directories/project-overview/${projectId}`, { params: { _t: Date.now() } }),
};

// ── Developer Agreement / Project-wise Land Owner Info (2026-12-26) ──
export const developerAgreementsApi = {
  getAll: (params?: Record<string, string>) => api.get("/api/developer-agreements", { params: { ...params, _t: Date.now() } }),
  create: (data: unknown) => api.post("/api/developer-agreements", data),
  update: (id: string, data: unknown) => api.put(`/api/developer-agreements/${id}`, data),
  delete: (id: string) => api.delete(`/api/developer-agreements/${id}`),
};
