export type SplitType = "equal" | "exact" | "percentage";

export type ExpenseCategory =
  | "food"
  | "lodging"
  | "transport"
  | "activities"
  | "groceries"
  | "other";

export type PaymentMethod =
  | "manual"
  | "etransfer"
  | "cash"
  | "wealthsimple"
  | "cashapp";

export interface PaymentHandles {
  etransferEmail: string | null;
  wealthsimpleHandle: string | null;
  cashappTag: string | null;
  venmoHandle: string | null;
}

export interface UserProfile {
  userId: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  defaultCurrency: string;
  paymentHandles: PaymentHandles;
}

export interface ReceiptItem {
  name: string;
  amount: number;
  assignedMemberIds?: string[];
}

export interface TripMember {
  id: string;
  trip_id: string;
  name: string;
  email: string | null;
  user_id: string | null;
  is_current_user: boolean;
  created_at: string;
  avatar_url?: string | null;
  payment_handles?: PaymentHandles | null;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  member_id: string;
  amount_cents: number;
  converted_amount_cents: number;
  percentage: number | null;
}

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  category: ExpenseCategory;
  amount_cents: number;
  currency: string;
  exchange_rate: number;
  converted_amount_cents: number;
  paid_by_member_id: string;
  split_type: SplitType;
  expense_date: string;
  notes: string | null;
  receipt_items: ReceiptItem[] | null;
  created_at: string;
  splits: ExpenseSplit[];
}

export interface Settlement {
  id: string;
  trip_id: string;
  from_member_id: string;
  to_member_id: string;
  amount_cents: number;
  currency: string;
  payment_method: PaymentMethod;
  status: string;
  note: string | null;
  settled_at: string;
}

export interface MemberBalance {
  memberId: string;
  name: string;
  isCurrentUser: boolean;
  paidCents: number;
  owedCents: number;
  netCents: number;
}

export interface SuggestedTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountCents: number;
}

export interface TripSummary {
  id: string;
  name: string;
  home_currency: string;
  created_at: string;
  member_count: number;
  expense_count: number;
  total_spent_cents: number;
  current_user_net_cents: number;
  unsettled_count: number;
}

export interface FriendTripBreakdown {
  tripId: string;
  tripName: string;
  currency: string;
  /** Positive means this friend owes you; negative means you owe this friend */
  netCents: number;
}

export interface FriendSummary {
  key: string;
  name: string;
  userId: string | null;
  avatarUrl: string | null;
  tripCount: number;
  balancesByCurrency: Array<{ currency: string; netCents: number }>;
  trips: FriendTripBreakdown[];
}

export interface MutualContact {
  key: string;
  name: string;
  userId: string | null;
  avatarUrl: string | null;
  tripCount: number;
}

export interface TripDetail {
  id: string;
  name: string;
  home_currency: string;
  invite_code: string | null;
  created_at: string;
  members: TripMember[];
  expenses: Expense[];
  settlements: Settlement[];
  balances: MemberBalance[];
  suggestedTransfers: SuggestedTransfer[];
  totalSpentCents: number;
}

export interface TripInvitePreview {
  tripId: string;
  tripName: string;
  homeCurrency: string;
  memberCount: number;
  alreadyJoined: boolean;
  unclaimedMembers: Array<{ id: string; name: string }>;
}

export interface ReceiptScanResult {
  mode: "live" | "sample";
  merchant: string;
  date: string;
  currency: string;
  total: number;
  subtotal: number | null;
  tax: number | null;
  tip: number | null;
  category: ExpenseCategory;
  items: ReceiptItem[];
  notes: string;
}
