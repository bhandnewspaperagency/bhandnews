import type {
  DbAgencySettings,
  DbBillItem,
  DbDailyBill,
  DbHawker,
  DbNewspaper,
} from '../db/schema';
import type { AgencySettings, BillingEntry, DailyBillingRecord, Hawker, NewspaperRate } from './types';

export function serializeHawker(row: DbHawker): Hawker {
  return {
    id: row.id,
    name: row.name,
    contact: row.contact,
    area: row.area,
    paymentType: row.paymentType,
    status: row.status,
    joinDate: row.joinDate,
  };
}

export function serializeNewspaper(
  row: DbNewspaper
): NewspaperRate & { id: number; isActive: boolean; sortOrder: number } {
  return {
    id: row.id,
    name: row.name,
    rate: Number(row.rate),
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

export function serializeBillItem(item: DbBillItem): BillingEntry {
  return {
    srNo: item.srNo,
    newspaper: item.newspaperName,
    rate: Number(item.rate),
    supplyQty: item.supplyQty,
    returnQty: item.returnQty,
    netQty: item.netQty,
    total: Number(item.total),
  };
}

export function serializeBill(bill: DbDailyBill, items: DbBillItem[]): DailyBillingRecord {
  return {
    id: bill.id,
    hawkerId: bill.hawkerId,
    hawkerName: bill.hawkerName,
    date: bill.date,
    entries: items
      .slice()
      .sort((a, b) => a.srNo - b.srNo)
      .map(serializeBillItem),
    totalBill: Number(bill.totalBill),
    whatsappSent: bill.whatsappSent,
    paymentStatus: bill.paymentStatus,
    paymentType: bill.paymentType,
  };
}

export function serializeSettings(row: DbAgencySettings): AgencySettings {
  return {
    agencyName: row.agencyName,
    ownerName: row.ownerName,
    phone: row.phone,
    email: row.email,
    city: row.city,
    address: row.address,
    defaultPaymentType: row.defaultPaymentType,
    whatsappEnabled: row.whatsappEnabled,
    whatsappTemplate: row.whatsappTemplate,
    googleSheetId: row.googleSheetId,
    autoSyncSheets: row.autoSyncSheets,
  };
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function toNumericString(value: number): string {
  return roundMoney(value).toFixed(2);
}
