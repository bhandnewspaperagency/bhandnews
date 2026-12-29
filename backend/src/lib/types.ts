export interface Hawker {
  id: number;
  name: string;
  contact: string;
  area: string;
  paymentType: 'Cash' | 'UPI' | 'Credit';
  status: 'Active' | 'Inactive';
  joinDate: string;
}

export interface BillingEntry {
  srNo: number;
  newspaper: string;
  rate: number;
  supplyQty: number;
  returnQty: number;
  netQty: number;
  total: number;
}

export interface DailyBillingRecord {
  id: string;
  hawkerId: number;
  hawkerName: string;
  date: string;
  entries: BillingEntry[];
  totalBill: number;
  whatsappSent: boolean;
  paymentStatus: 'Pending' | 'Partial' | 'Paid';
  paymentType: 'Cash' | 'UPI' | 'Credit';
}

export interface MonthlyTrackerRow {
  hawkerId: number;
  hawkerName: string;
  newspapers: Record<string, number>;
  grandTotal: number;
}

export interface NewspaperRate {
  name: string;
  rate: number;
}

export interface AgencySettings {
  agencyName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  defaultPaymentType: 'Cash' | 'UPI' | 'Credit';
  whatsappEnabled: boolean;
  whatsappTemplate: string;
  googleSheetId: string;
  autoSyncSheets: boolean;
}

export const DEFAULT_SETTINGS: AgencySettings = {
  agencyName: 'Bhand News Paper Agency',
  ownerName: 'Admin',
  phone: '9876543200',
  email: 'admin@bhandnews.in',
  city: 'Nashik',
  address: 'Nashik Road, Maharashtra',
  defaultPaymentType: 'Cash',
  whatsappEnabled: true,
  whatsappTemplate:
    'Hello {hawkerName}, your Bhand News bill for {date} is ₹{totalBill}. Please confirm payment. Thank you!',
  googleSheetId: '',
  autoSyncSheets: false,
};
