import React, { useState, useMemo, useEffect } from 'react';
import { 
  Folder, 
  FolderOpen, 
  ChevronDown, 
  ChevronRight, 
  Plus, 
  Minus,
  Filter,
  Edit3, 
  Check, 
  X, 
  BookOpen, 
  Landmark, 
  Wallet, 
  CreditCard, 
  PiggyBank, 
  HandCoins, 
  Layers,
  Search,
  CheckCircle2,
  Trash2,
  FolderPlus,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Sparkles,
  Building2,
  Briefcase,
  TrendingUp,
  Coins,
  Receipt,
  Tag,
  ShieldCheck,
  CircleDollarSign,
  Table,
  GitFork,
  Clock,
  FileText,
  FileSpreadsheet,
  Download,
  Link2,
  ArrowUpDown
} from 'lucide-react';
import { formatCurrency, formatDate, getTodayLocalDateString, getTransferFlowStyle } from '../../utils/formatters';
import type { Account, AccountType, Transaction } from '../../types';
import { BankLogo, BankLogoPicker, resolveBankLogoId } from '../common/BankLogo';
import { CoaTableView } from './CoaTableView';
import { CoaDiagramView } from './CoaDiagramView';
import { getSettlementStatus, getStoredSettlementTolerance } from '../../utils/settlement';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { registerBackHandler } from '../../utils/backNavigation';

interface ChartOfAccountsProps {
  accounts: Account[];
  transactions?: Transaction[];
  onOpenNewAccount: (defaultType?: AccountType) => void;
  onEditAccount: (account: Account) => void;
  onSaveAccount: (account: Account) => Promise<void>;
  onDeleteAccount?: (id: string) => Promise<void>;
  onOpenPassbook: (account: Account) => void;
  onSelectTxn?: (txn: Transaction) => void;
  onAddTransaction?: (account?: Account) => void;
}

export interface CategoryDefinition {
  id?: string;
  type: AccountType;
  title: string;
  description: string;
  icon?: React.ElementType;
  iconName?: string;
  color: string;
  isCustom?: boolean;
  parentId?: string; // ID/key of parent category; undefined or 'MAIN' means top-level Main Category
}

export const CATEGORY_ICON_MAP: Record<string, React.ElementType> = {
  Landmark,
  Wallet,
  CreditCard,
  PiggyBank,
  HandCoins,
  Layers,
  Building2,
  Briefcase,
  TrendingUp,
  Coins,
  Receipt,
  Tag,
  Folder,
  ShieldCheck,
  CircleDollarSign
};

export const AVAILABLE_CATEGORY_ICONS = [
  { id: 'Landmark', label: 'Bank', icon: Landmark },
  { id: 'Wallet', label: 'Wallet', icon: Wallet },
  { id: 'CreditCard', label: 'Card', icon: CreditCard },
  { id: 'PiggyBank', label: 'Piggy Bank', icon: PiggyBank },
  { id: 'HandCoins', label: 'Coins', icon: HandCoins },
  { id: 'Layers', label: 'Layers', icon: Layers },
  { id: 'Building2', label: 'Building', icon: Building2 },
  { id: 'Briefcase', label: 'Business', icon: Briefcase },
  { id: 'TrendingUp', label: 'Invest', icon: TrendingUp },
  { id: 'Coins', label: 'Gold', icon: Coins },
  { id: 'Receipt', label: 'Receipt', icon: Receipt },
  { id: 'Tag', label: 'Tag', icon: Tag },
  { id: 'Folder', label: 'Folder', icon: Folder },
  { id: 'ShieldCheck', label: 'Safety', icon: ShieldCheck },
  { id: 'CircleDollarSign', label: 'Dollar', icon: CircleDollarSign }
];

export const ACCOUNT_COLORS = [
  '#0284c7', // Sky blue
  '#ea580c', // Orange
  '#10b981', // Emerald
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#f59e0b', // Amber
  '#64748b'  // Slate
];

const DEFAULT_CATEGORIES: CategoryDefinition[] = [
  {
    type: 'BANK',
    title: 'Bank Accounts',
    description: 'Savings, Salary, and Checking bank accounts',
    icon: Landmark,
    iconName: 'Landmark',
    color: '#0284c7'
  },
  {
    type: 'CASH',
    title: 'Cash & Wallets',
    description: 'Physical cash in hand, petty cash, and mobile wallets',
    icon: Wallet,
    iconName: 'Wallet',
    color: '#10b981'
  },
  {
    type: 'CREDIT_CARD',
    title: 'Credit Cards',
    description: 'Credit cards and revolving credit lines (Liabilities)',
    icon: CreditCard,
    iconName: 'CreditCard',
    color: '#f43f5e'
  },
  {
    type: 'INVESTMENT',
    title: 'Investments & Wealth',
    description: 'Mutual funds, Stocks, Fixed Deposits, PF & Gold',
    icon: PiggyBank,
    iconName: 'PiggyBank',
    color: '#8b5cf6'
  },
  {
    type: 'LOAN',
    title: 'Loans & Borrowings',
    description: 'Personal loans, Home loans, Vehicle finance',
    icon: HandCoins,
    iconName: 'HandCoins',
    color: '#ea580c'
  },
  {
    type: 'OTHER',
    title: 'Other Accounts',
    description: 'Miscellaneous assets, reserves, and general ledgers',
    icon: Layers,
    iconName: 'Layers',
    color: '#64748b'
  }
];

const getCategoryIcon = (type: AccountType): React.ElementType => {
  switch (type) {
    case 'BANK': return Landmark;
    case 'CASH': return Wallet;
    case 'CREDIT_CARD': return CreditCard;
    case 'INVESTMENT': return PiggyBank;
    case 'LOAN': return HandCoins;
    default: return Layers;
  }
};

const getDefaultIconNameForType = (type: AccountType): string => {
  switch (type) {
    case 'BANK': return 'Landmark';
    case 'CASH': return 'Wallet';
    case 'CREDIT_CARD': return 'CreditCard';
    case 'INVESTMENT': return 'PiggyBank';
    case 'LOAN': return 'HandCoins';
    default: return 'Layers';
  }
};

export const resolveCategoryIcon = (cat: CategoryDefinition): React.ElementType => {
  if (cat.iconName && CATEGORY_ICON_MAP[cat.iconName]) {
    return CATEGORY_ICON_MAP[cat.iconName];
  }
  return getCategoryIcon(cat.type);
};

export const ChartOfAccounts: React.FC<ChartOfAccountsProps> = ({
  accounts,
  transactions = [],
  onOpenNewAccount,
  onEditAccount,
  onSaveAccount,
  onDeleteAccount,
  onOpenPassbook,
  onSelectTxn,
  onAddTransaction
}) => {
  // Category List state (combines default categories and user-created custom categories)
  const [categoriesList, setCategoriesList] = useState<CategoryDefinition[]>(() => {
    try {
      const saved = localStorage.getItem('chuvadi_custom_categories_list');
      if (saved) {
        const parsed: CategoryDefinition[] = JSON.parse(saved);
        return parsed.map(c => ({
          ...c,
          icon: (c.iconName && CATEGORY_ICON_MAP[c.iconName]) || getCategoryIcon(c.type)
        }));
      }
    } catch {}
    return DEFAULT_CATEGORIES;
  });

  // Custom Category Heading Names (persisted in localStorage)
  const [customCategoryNames, setCustomCategoryNames] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('chuvadi_custom_category_names');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  // Collapsed state for each category & subcategory
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Active View State: 'CATEGORISED' | 'TABLE' | 'DIAGRAM'
  const [activeView, setActiveView] = useState<'CATEGORISED' | 'TABLE' | 'DIAGRAM'>(() => {
    try {
      const saved = localStorage.getItem('chuvadi_coa_active_view');
      if (saved === 'CATEGORISED' || saved === 'TABLE' || saved === 'DIAGRAM') {
        return saved;
      }
    } catch {}
    return 'CATEGORISED';
  });

  const handleViewChange = (view: 'CATEGORISED' | 'TABLE' | 'DIAGRAM') => {
    setActiveView(view);
    try {
      localStorage.setItem('chuvadi_coa_active_view', view);
    } catch {}
  };

  // Top "+ New" Dropdown Menu state
  const [isNewMenuOpen, setIsNewMenuOpen] = useState<boolean>(false);

  // "Add Category" Modal state
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState<boolean>(false);
  const [newCatName, setNewCatName] = useState<string>('');
  const [newCatParentId, setNewCatParentId] = useState<string>('MAIN');
  const [newCatIsLiability, setNewCatIsLiability] = useState<boolean>(false);
  const [newCatIconName, setNewCatIconName] = useState<string>('Landmark');
  const [newCatDesc, setNewCatDesc] = useState<string>('');
  const [newCatColor, setNewCatColor] = useState<string>('#0284c7');

  // Account Pop-up State (Triggered by clicking on an account)
  const [selectedAccountForPopup, setSelectedAccountForPopup] = useState<Account | null>(null);
  const [isEditingAccountInPopup, setIsEditingAccountInPopup] = useState<boolean>(false);
  const [popupAccountName, setPopupAccountName] = useState<string>('');
  const [popupAccountType, setPopupAccountType] = useState<AccountType>('BANK');
  const [popupAccountCategoryId, setPopupAccountCategoryId] = useState<string>('BANK');
  const [popupAccountIcon, setPopupAccountIcon] = useState<string>('none');
  const [popupAccountOpeningBalance, setPopupAccountOpeningBalance] = useState<string>('0');
  const [popupAccountInstitution, setPopupAccountInstitution] = useState<string>('');
  const [popupAccountAccountNumber, setPopupAccountAccountNumber] = useState<string>('');
  const [popupAccountColor, setPopupAccountColor] = useState<string>('#0284c7');
  const [popupAccountIsLiability, setPopupAccountIsLiability] = useState<boolean>(false);
  const [popupAccountEnableMapping, setPopupAccountEnableMapping] = useState<boolean>(false);
  const [popupTxnSearch, setPopupTxnSearch] = useState<string>('');
  const [isSavingAccountPopup, setIsSavingAccountPopup] = useState<boolean>(false);
  const [isDeletingAccountPopup, setIsDeletingAccountPopup] = useState<boolean>(false);

  // PDF Export Dialog State for Account Passbook
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [pdfPreset, setPdfPreset] = useState<'all' | 'this_month' | 'last_month' | 'last_30_days' | 'this_year' | 'custom'>('all');
  const [pdfStartDate, setPdfStartDate] = useState<string>('');
  const [pdfEndDate, setPdfEndDate] = useState<string>('');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  // Add Account Modal State (Triggered by + New -> Add Account)
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState<boolean>(false);
  const [newAccountName, setNewAccountName] = useState<string>('');
  const [newAccountCategoryId, setNewAccountCategoryId] = useState<string>('BANK');
  const [newAccountOpeningBalance, setNewAccountOpeningBalance] = useState<string>('0');
  const [newAccountInstitution, setNewAccountInstitution] = useState<string>('');
  const [newAccountAccountNumber, setNewAccountAccountNumber] = useState<string>('');
  const [newAccountIcon, setNewAccountIcon] = useState<string>('none');
  const [newAccountColor, setNewAccountColor] = useState<string>('#0284c7');
  const [newAccountIsLiability, setNewAccountIsLiability] = useState<boolean>(false);
  const [newAccountEnableMapping, setNewAccountEnableMapping] = useState<boolean>(false);
  const [isSavingNewAccount, setIsSavingNewAccount] = useState<boolean>(false);

  // Category Heading Pop-up State (Triggered by clicking on category heading)
  const [selectedCategoryForPopup, setSelectedCategoryForPopup] = useState<CategoryDefinition | null>(null);
  const [isEditingCategoryInPopup, setIsEditingCategoryInPopup] = useState<boolean>(false);
  const [popupCategoryName, setPopupCategoryName] = useState<string>('');
  const [popupCategoryParentId, setPopupCategoryParentId] = useState<string>('MAIN');
  const [popupCategoryIsLiability, setPopupCategoryIsLiability] = useState<boolean>(false);
  const [popupCategoryIconName, setPopupCategoryIconName] = useState<string>('Landmark');
  const [popupCategoryColor, setPopupCategoryColor] = useState<string>('#0284c7');
  const [isSavingCategoryPopup, setIsSavingCategoryPopup] = useState<boolean>(false);
  const [isDeletingCategoryPopup, setIsDeletingCategoryPopup] = useState<boolean>(false);

  const isAnyCoaOverlayOpen = Boolean(
    selectedAccountForPopup || 
    isAddAccountModalOpen || 
    isAddCategoryModalOpen || 
    selectedCategoryForPopup || 
    showPdfModal
  );
  useBodyScrollLock(isAnyCoaOverlayOpen);

  useEffect(() => {
    return registerBackHandler('chart-of-accounts-view', 60, () => {
      if (showPdfModal) {
        setShowPdfModal(false);
        return true;
      }
      if (isEditingAccountInPopup) {
        setIsEditingAccountInPopup(false);
        return true;
      }
      if (selectedAccountForPopup) {
        handleCloseAccountPopup();
        return true;
      }
      if (isAddAccountModalOpen) {
        setIsAddAccountModalOpen(false);
        return true;
      }
      if (isAddCategoryModalOpen) {
        setIsAddCategoryModalOpen(false);
        return true;
      }
      if (selectedCategoryForPopup) {
        setSelectedCategoryForPopup(null);
        return true;
      }
      return false;
    });
  }, [showPdfModal, isEditingAccountInPopup, selectedAccountForPopup, isAddAccountModalOpen, isAddCategoryModalOpen, selectedCategoryForPopup]);

  // Separate top-level / main categories from sub-categories
  const { mainCategories, subCategoriesByParent, allCategoryKeys } = useMemo(() => {
    const allKeys = new Set(categoriesList.map(c => c.id || c.type));
    const main: CategoryDefinition[] = [];
    const subMap = new Map<string, CategoryDefinition[]>();

    for (const cat of categoriesList) {
      const parent = cat.parentId;
      if (parent && parent !== 'MAIN' && allKeys.has(parent)) {
        if (!subMap.has(parent)) {
          subMap.set(parent, []);
        }
        subMap.get(parent)?.push(cat);
      } else {
        main.push(cat);
      }
    }
    return { mainCategories: main, subCategoriesByParent: subMap, allCategoryKeys: allKeys };
  }, [categoriesList]);

  // Group accounts by category key (supports explicit categoryId or falls back to acc.type)
  const groupedAccounts = useMemo(() => {
    const map = new Map<string, Account[]>();
    for (const cat of categoriesList) {
      const key = cat.id || cat.type;
      map.set(key, []);
    }

    for (const acc of accounts) {
      let matchedKey: string | undefined = acc.categoryId;
      if (!matchedKey || !map.has(matchedKey)) {
        // Fallback: match to a main category with matching type, or any category with matching type
        const matchingCat = categoriesList.find(c => (!c.parentId || c.parentId === 'MAIN') && c.type === acc.type)
          || categoriesList.find(c => c.type === acc.type);
        matchedKey = matchingCat ? (matchingCat.id || matchingCat.type) : (acc.type || 'OTHER');
      }

      if (!map.has(matchedKey)) {
        map.set(matchedKey, []);
      }
      map.get(matchedKey)?.push(acc);
    }
    return map;
  }, [accounts, categoriesList]);

  // Overall totals
  const totalBalance = useMemo(() => {
    return accounts.reduce((sum, acc) => sum + (acc.balance || 0), 0);
  }, [accounts]);

  // Toggle category collapse
  const toggleCategory = (key: string) => {
    setCollapsedCategories(prev => {
      const current = prev[key] ?? true;
      return {
        ...prev,
        [key]: !current
      };
    });
  };

  const collapseAll = () => {
    const all: Record<string, boolean> = {};
    for (const cat of categoriesList) {
      const key = cat.id || cat.type;
      all[key] = true;
    }
    setCollapsedCategories(all);
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    for (const cat of categoriesList) {
      const key = cat.id || cat.type;
      all[key] = false;
    }
    setCollapsedCategories(all);
  };

  // Helper to get category title (custom or default)
  const getCategoryTitle = (cat: CategoryDefinition) => {
    const key = cat.id || cat.type;
    return customCategoryNames[key] || cat.title;
  };

  const getCategoryDefinitionByType = (type: AccountType): CategoryDefinition => {
    return categoriesList.find(c => c.type === type) || categoriesList[0] || DEFAULT_CATEGORIES[0];
  };

  // Reusable Category Icon Picker Component
  const renderCategoryIconPicker = (
    selectedIcon: string, 
    onSelect: (id: string) => void
  ) => {
    return (
      <div className="grid grid-cols-5 sm:grid-cols-8 gap-2 p-2 bg-[#0a0e14] rounded-xl border border-slate-800 max-h-40 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
        {AVAILABLE_CATEGORY_ICONS.map((item) => {
          const IconComp = item.icon;
          const isSelected = selectedIcon === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onSelect(item.id)}
              title={item.label}
              className={`p-2 rounded-xl flex flex-col items-center justify-center gap-1 transition ${
                isSelected
                  ? 'bg-amber-500/20 border-2 border-amber-500 text-amber-300 scale-105 shadow-md'
                  : 'bg-[#121820] border border-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <IconComp size={18} />
              <span className="text-[9px] truncate max-w-full font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  // -------------------------------------------------------------
  // Account Pop-up Handlers & Transactions Calculations
  // -------------------------------------------------------------
  const handleOpenAccountPopup = (acc: Account) => {
    setSelectedAccountForPopup(acc);
    setPopupAccountName(acc.name || '');
    setPopupAccountType(acc.type || 'BANK');
    const isLiab = acc.type === 'CREDIT_CARD' || acc.type === 'LOAN';
    setPopupAccountIsLiability(isLiab);
    const matchedCat = categoriesList.find(c => (c.id || c.type) === acc.categoryId)
      || categoriesList.find(c => (!c.parentId || c.parentId === 'MAIN') && c.type === acc.type)
      || categoriesList[0];
    setPopupAccountCategoryId(acc.categoryId || (matchedCat ? (matchedCat.id || matchedCat.type) : 'BANK'));
    setPopupAccountIcon(acc.icon || resolveBankLogoId(acc.icon, acc.name, acc.institution));
    setPopupAccountInstitution(acc.institution || '');
    setPopupAccountAccountNumber(acc.accountNumber || '');
    setPopupAccountColor(acc.color || '#0284c7');
    const parsedOp = Number(acc.openingBalance);
    const op =
      acc.openingBalance !== undefined &&
      acc.openingBalance !== null &&
      String(acc.openingBalance).trim() !== '' &&
      Number.isFinite(parsedOp)
        ? parsedOp
        : (Number.isFinite(Number(acc.balance)) ? Number(acc.balance) : 0);
    setPopupAccountOpeningBalance(String(op));
    setPopupAccountEnableMapping(!!acc.enableMapping);
    setIsEditingAccountInPopup(false);
    setPopupTxnSearch('');
  };

  const handleCloseAccountPopup = () => {
    setSelectedAccountForPopup(null);
    setIsEditingAccountInPopup(false);
    setPopupTxnSearch('');
    setPopupFilterType('ALL');
    setPopupFilterStatus('ALL');
    setPopupSortBy('DATE_DESC');
    setShowPopupFilterMenu(false);
    setShowPopupSortMenu(false);
  };

  const [popupPassbookViewMode, setPopupPassbookViewMode] = useState<'chronological' | 'mapped'>('chronological');
  const [popupFilterType, setPopupFilterType] = useState<'ALL' | 'INFLOW' | 'OUTFLOW' | 'TRANSFER'>('ALL');
  const [popupFilterStatus, setPopupFilterStatus] = useState<'ALL' | 'SETTLED' | 'UNSETTLED'>('ALL');
  const [popupSortBy, setPopupSortBy] = useState<'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'AMOUNT_ASC'>('DATE_DESC');
  const [showPopupFilterMenu, setShowPopupFilterMenu] = useState<boolean>(false);
  const [showPopupSortMenu, setShowPopupSortMenu] = useState<boolean>(false);

  // Transactions involving the currently selected account for the popup, sorted strictly by transaction date & time
  const selectedAccountTxns = useMemo(() => {
    if (!selectedAccountForPopup) return [];
    const accId = selectedAccountForPopup.id;
    return (transactions || [])
      .filter((t) => t.fromAccountId === accId || t.toAccountId === accId)
      .sort((a, b) => {
        // Strict sort based on transaction date and time
        const dateComp = (b.date || '').localeCompare(a.date || '');
        if (dateComp !== 0) return dateComp;
        const timeComp = (b.time || '00:00').localeCompare(a.time || '00:00');
        if (timeComp !== 0) return timeComp;
        return (b.timestamp || 0) - (a.timestamp || 0);
      });
  }, [selectedAccountForPopup, transactions]);

  // Compute total credits, total debits, and net transaction total for this account (active only)
  const { totalCredits, totalDebits, netTransactions } = useMemo(() => {
    if (!selectedAccountForPopup) return { totalCredits: 0, totalDebits: 0, netTransactions: 0 };
    const accId = selectedAccountForPopup.id;
    let credits = 0;
    let debits = 0;
    for (const t of selectedAccountTxns) {
      if (t.disabled) continue; // Excluded from account balance totals
      if ((t.type === 'INCOME' && t.toAccountId === accId) || (t.type === 'TRANSFER' && t.toAccountId === accId)) {
        credits += Number(t.amount) || 0;
      } else if ((t.type === 'EXPENSE' && t.fromAccountId === accId) || (t.type === 'TRANSFER' && t.fromAccountId === accId)) {
        debits += Number(t.amount) || 0;
      }
    }
    return { totalCredits: credits, totalDebits: debits, netTransactions: credits - debits };
  }, [selectedAccountForPopup, selectedAccountTxns]);

  const openingAccountBalance = useMemo(() => {
    if (!selectedAccountForPopup) return 0;
    const parsedOp = Number(selectedAccountForPopup.openingBalance);
    if (
      selectedAccountForPopup.openingBalance !== undefined &&
      selectedAccountForPopup.openingBalance !== null &&
      String(selectedAccountForPopup.openingBalance).trim() !== '' &&
      Number.isFinite(parsedOp)
    ) {
      return parsedOp;
    }
    return Number.isFinite(Number(selectedAccountForPopup.balance)) ? Number(selectedAccountForPopup.balance) : 0;
  }, [selectedAccountForPopup]);

  const currentAccountBalance = useMemo(() => {
    return openingAccountBalance + netTransactions;
  }, [openingAccountBalance, netTransactions]);

  // Running balance calculated strictly chronologically based on transaction date & time
  const popupRunningBalancesMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!selectedAccountForPopup) return map;
    const accId = selectedAccountForPopup.id;

    const chronologicalTxns = (transactions || [])
      .filter((t) => t.fromAccountId === accId || t.toAccountId === accId)
      .sort((a, b) => {
        const dateComp = (a.date || '').localeCompare(b.date || '');
        if (dateComp !== 0) return dateComp;
        const timeComp = (a.time || '00:00').localeCompare(b.time || '00:00');
        if (timeComp !== 0) return timeComp;
        return (a.timestamp || 0) - (b.timestamp || 0);
      });

    let current = openingAccountBalance;
    for (const t of chronologicalTxns) {
      if (!t.disabled) {
        const isCredit = (t.type === 'INCOME' && t.toAccountId === accId) || (t.type === 'TRANSFER' && t.toAccountId === accId);
        const isDebit = (t.type === 'EXPENSE' && t.fromAccountId === accId) || (t.type === 'TRANSFER' && t.fromAccountId === accId);
        const amt = Number(t.amount) || 0;
        if (isCredit) {
          current += amt;
        } else if (isDebit) {
          current -= amt;
        }
      }
      map.set(t.id, current);
    }
    return map;
  }, [selectedAccountForPopup, transactions, openingAccountBalance]);

  const liveEditingCurrentBalance = useMemo(() => {
    const op = parseFloat(popupAccountOpeningBalance) || 0;
    return op + netTransactions;
  }, [popupAccountOpeningBalance, netTransactions]);

  // Check if at least one transaction entry exists
  const hasTransactions = selectedAccountTxns.length > 0;

  // Filtered popup transactions for embedded passbook search, type filter, status filter, and custom sort
  const filteredPopupTxns = useMemo(() => {
    if (!selectedAccountForPopup) return [];
    const accId = selectedAccountForPopup.id;
    const tolerance = getStoredSettlementTolerance();

    let list = selectedAccountTxns;

    // Search filter
    if (popupTxnSearch.trim()) {
      const query = popupTxnSearch.toLowerCase();
      list = list.filter((t) => 
        t.description?.toLowerCase().includes(query) ||
        t.category?.toLowerCase().includes(query) ||
        t.date?.includes(query) ||
        (t.time && t.time.includes(query)) ||
        String(t.amount).includes(query)
      );
    }

    // Type filter
    if (popupFilterType === 'INFLOW') {
      list = list.filter(t => (t.type === 'INCOME' && t.toAccountId === accId) || (t.type === 'TRANSFER' && t.toAccountId === accId) || (t.type === 'EXPENSE' && t.fromAccountId === accId && t.amount < 0));
    } else if (popupFilterType === 'OUTFLOW') {
      list = list.filter(t => (t.type === 'EXPENSE' && t.fromAccountId === accId && t.amount >= 0) || (t.type === 'TRANSFER' && t.fromAccountId === accId));
    } else if (popupFilterType === 'TRANSFER') {
      list = list.filter(t => t.type === 'TRANSFER');
    }

    // Settlement status filter (if mapping is enabled)
    if (selectedAccountForPopup.enableMapping && popupFilterStatus !== 'ALL') {
      list = list.filter(t => {
        const s = getSettlementStatus(t, transactions || [], tolerance);
        return popupFilterStatus === 'SETTLED' ? s.isSettled : !s.isSettled;
      });
    }

    // Sorting
    return [...list].sort((a, b) => {
      if (popupSortBy === 'DATE_DESC') {
        const dateComp = (b.date || '').localeCompare(a.date || '');
        if (dateComp !== 0) return dateComp;
        const timeComp = (b.time || '00:00').localeCompare(a.time || '00:00');
        if (timeComp !== 0) return timeComp;
        return (b.timestamp || 0) - (a.timestamp || 0);
      }
      if (popupSortBy === 'DATE_ASC') {
        const dateComp = (a.date || '').localeCompare(b.date || '');
        if (dateComp !== 0) return dateComp;
        const timeComp = (a.time || '00:00').localeCompare(b.time || '00:00');
        if (timeComp !== 0) return timeComp;
        return (a.timestamp || 0) - (b.timestamp || 0);
      }
      if (popupSortBy === 'AMOUNT_DESC') {
        const amtComp = (b.amount || 0) - (a.amount || 0);
        if (amtComp !== 0) return amtComp;
        return (b.date || '').localeCompare(a.date || '');
      }
      if (popupSortBy === 'AMOUNT_ASC') {
        const amtComp = (a.amount || 0) - (b.amount || 0);
        if (amtComp !== 0) return amtComp;
        return (b.date || '').localeCompare(a.date || '');
      }
      return 0;
    });
  }, [selectedAccountTxns, selectedAccountForPopup, popupTxnSearch, popupFilterType, popupFilterStatus, popupSortBy, transactions]);

  // Grouped transactions based on settlement mapping for toggle view in ChartOfAccounts
  const popupMappedGroupsData = useMemo(() => {
    if (!selectedAccountForPopup || !selectedAccountForPopup.enableMapping) {
      return { groups: [], unmapped: [] };
    }
    const tolerance = getStoredSettlementTolerance();
    const processedIds = new Set<string>();
    const groups: {
      parent: Transaction;
      settlements: Transaction[];
      status: ReturnType<typeof getSettlementStatus>;
    }[] = [];
    const unmapped: Transaction[] = [];

    // Pass 1: Primary transactions with children mapped
    for (const t of filteredPopupTxns) {
      if (processedIds.has(t.id)) continue;
      const children = (transactions || []).filter(c => c.mappedTransactionId === t.id);
      if (children.length > 0) {
        processedIds.add(t.id);
        children.forEach(c => processedIds.add(c.id));
        groups.push({
          parent: t,
          settlements: children.sort((a, b) => (a.date || '').localeCompare(b.date || '')),
          status: getSettlementStatus(t, transactions || [], tolerance)
        });
      }
    }

    // Pass 2: Child transactions whose parent is in transactions
    for (const t of filteredPopupTxns) {
      if (processedIds.has(t.id)) continue;
      if (t.mappedTransactionId) {
        const parent = (transactions || []).find(p => p.id === t.mappedTransactionId);
        if (parent) {
          processedIds.add(t.id);
          processedIds.add(parent.id);
          const allSiblings = (transactions || []).filter(c => c.mappedTransactionId === parent.id);
          allSiblings.forEach(c => processedIds.add(c.id));
          groups.push({
            parent,
            settlements: allSiblings.sort((a, b) => (a.date || '').localeCompare(b.date || '')),
            status: getSettlementStatus(parent, transactions || [], tolerance)
          });
        } else {
          unmapped.push(t);
        }
      } else {
        unmapped.push(t);
      }
    }

    return { groups, unmapped };
  }, [selectedAccountForPopup, filteredPopupTxns, transactions]);

  const applyDatePreset = (preset: 'all' | 'this_month' | 'last_month' | 'last_30_days' | 'this_year' | 'custom') => {
    setPdfPreset(preset);
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    if (preset === 'all') {
      const allDates = selectedAccountTxns.map(t => t.date).filter(Boolean).sort();
      setPdfStartDate(allDates[0] || `${yyyy}-01-01`);
      setPdfEndDate(todayStr);
    } else if (preset === 'this_month') {
      setPdfStartDate(`${yyyy}-${mm}-01`);
      setPdfEndDate(todayStr);
    } else if (preset === 'last_month') {
      const prevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
      const pY = prevMonth.getFullYear();
      const pM = String(prevMonth.getMonth() + 1).padStart(2, '0');
      const lastDay = String(prevMonthEnd.getDate()).padStart(2, '0');
      setPdfStartDate(`${pY}-${pM}-01`);
      setPdfEndDate(`${pY}-${pM}-${lastDay}`);
    } else if (preset === 'last_30_days') {
      const past30 = new Date();
      past30.setDate(past30.getDate() - 30);
      const pY = past30.getFullYear();
      const pM = String(past30.getMonth() + 1).padStart(2, '0');
      const pD = String(past30.getDate()).padStart(2, '0');
      setPdfStartDate(`${pY}-${pM}-${pD}`);
      setPdfEndDate(todayStr);
    } else if (preset === 'this_year') {
      setPdfStartDate(`${yyyy}-01-01`);
      setPdfEndDate(todayStr);
    }
  };

  const handleOpenPdfExport = () => {
    applyDatePreset('all');
    setShowPdfModal(true);
  };

  const handleExportCsv = () => {
    if (!selectedAccountForPopup) return;
    const acc = selectedAccountForPopup;
    const accId = acc.id;
    const tolerance = getStoredSettlementTolerance();

    const escapeCsv = (val: string | number | undefined | null) => {
      const str = val === undefined || val === null ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Date',
      'Time',
      'Description',
      'Category',
      'Type',
      'Debit (INR)',
      'Credit (INR)',
      'Balance (INR)',
      'Status'
    ];
    if (acc.enableMapping) {
      headers.push('Settlement Status', 'Settled (INR)', 'Remaining Diff (INR)');
    }

    const rows = filteredPopupTxns.map((t) => {
      const isDebit =
        (t.type === 'EXPENSE' && t.fromAccountId === accId) ||
        (t.type === 'TRANSFER' && t.fromAccountId === accId);
      const isCredit =
        (t.type === 'INCOME' && t.toAccountId === accId) ||
        (t.type === 'TRANSFER' && t.toAccountId === accId);
      const isTransfer = t.type === 'TRANSFER';
      const amt = Number(t.amount) || 0;

      const isActualCredit = isCredit || (isDebit && amt < 0);
      const isActualDebit = isDebit && amt >= 0;
      const displayAmt = Math.abs(amt);

      const fromAcc = accounts.find((a) => a.id === t.fromAccountId)?.name || 'Source';
      const toAcc = accounts.find((a) => a.id === t.toAccountId)?.name || 'Dest';
      const descText = isTransfer
        ? `${fromAcc} -> ${toAcc}${t.description ? ` (${t.description})` : ''}`
        : t.description || 'Transaction';

      const runningBal = popupRunningBalancesMap.get(t.id);

      const baseRow: (string | number)[] = [
        escapeCsv(t.date || ''),
        escapeCsv(t.time || ''),
        escapeCsv(descText),
        escapeCsv(t.category || (isTransfer ? 'Transfer' : '')),
        escapeCsv(t.type),
        isActualDebit ? displayAmt : '',
        isActualCredit ? displayAmt : '',
        runningBal !== undefined ? runningBal : '',
        t.disabled ? 'Disabled' : 'Active'
      ];

      if (acc.enableMapping) {
        const s = getSettlementStatus(t, transactions || [], tolerance);
        baseRow.push(
          s.isSettled ? 'Settled' : 'Unsettled',
          s.totalSettled,
          s.remainingDifference
        );
      }

      return baseRow.join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const sanitizedName = acc.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const todayStr = getTodayLocalDateString();
    link.href = url;
    link.download = `${sanitizedName}_Passbook_${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  /**
   * Helper to format numbers for PDF export with Indian digit grouping and 2 decimal places
   * Avoids unrenderable unicode currency glyphs in standard PDF Helvetica
   */
  const formatPdfAmount = (val: number | undefined | null): string => {
    if (val === undefined || val === null || isNaN(val)) return '0.00';
    const abs = Math.abs(val);
    const formatted = abs.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return val < 0 ? `-${formatted}` : formatted;
  };

  const handleGeneratePdf = () => {
    if (!selectedAccountForPopup) return;
    setIsExportingPdf(true);

    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4'
      });

      const sDate = pdfStartDate || '2000-01-01';
      const eDate = pdfEndDate || '2099-12-31';
      const tolerance = getStoredSettlementTolerance();

      let periodOpening = openingAccountBalance;
      const priorTxns = (transactions || []).filter(t => 
        (t.fromAccountId === selectedAccountForPopup.id || t.toAccountId === selectedAccountForPopup.id) && 
        t.date < sDate
      );
      for (const t of priorTxns) {
        if (t.disabled) continue;
        if ((t.type === 'INCOME' && t.toAccountId === selectedAccountForPopup.id) || (t.type === 'TRANSFER' && t.toAccountId === selectedAccountForPopup.id)) {
          periodOpening += Number(t.amount) || 0;
        } else if ((t.type === 'EXPENSE' && t.fromAccountId === selectedAccountForPopup.id) || (t.type === 'TRANSFER' && t.fromAccountId === selectedAccountForPopup.id)) {
          periodOpening -= Number(t.amount) || 0;
        }
      }

      const rangeTxns = (transactions || [])
        .filter(t => (t.fromAccountId === selectedAccountForPopup.id || t.toAccountId === selectedAccountForPopup.id) && t.date >= sDate && t.date <= eDate)
        .sort((a, b) => {
          const dateComp = (a.date || '').localeCompare(b.date || '');
          if (dateComp !== 0) return dateComp;
          const timeComp = (a.time || '00:00').localeCompare(b.time || '00:00');
          if (timeComp !== 0) return timeComp;
          return (a.timestamp || 0) - (b.timestamp || 0);
        });

      let periodCredits = 0;
      let periodDebits = 0;
      let runningBalance = periodOpening;

      const tableHeaders = [
        ['Date', 'Description', 'Category', 'Debit (INR)', 'Credit (INR)', 'Balance (INR)']
      ];

      if (selectedAccountForPopup.enableMapping) {
        tableHeaders[0].push('Settlement');
      }

      const tableRows: (string | number)[][] = [];

      const initialRow = [
        formatDate(sDate),
        'PERIOD OPENING BALANCE',
        '-',
        '-',
        '-',
        formatPdfAmount(periodOpening)
      ];
      if (selectedAccountForPopup.enableMapping) {
        initialRow.push('-');
      }
      tableRows.push(initialRow);

      for (const t of rangeTxns) {
        const isDebit = (t.type === 'EXPENSE' && t.fromAccountId === selectedAccountForPopup.id) || (t.type === 'TRANSFER' && t.fromAccountId === selectedAccountForPopup.id);
        const isCredit = (t.type === 'INCOME' && t.toAccountId === selectedAccountForPopup.id) || (t.type === 'TRANSFER' && t.toAccountId === selectedAccountForPopup.id);
        const isTransfer = t.type === 'TRANSFER';
        const amt = Number(t.amount) || 0;

        const isActualCredit = isCredit || (isDebit && amt < 0);
        const isActualDebit = isDebit && amt >= 0;
        const displayAmt = Math.abs(amt);

        if (!t.disabled) {
          if (isActualDebit) {
            periodDebits += displayAmt;
            runningBalance -= displayAmt;
          } else if (isActualCredit) {
            periodCredits += displayAmt;
            runningBalance += displayAmt;
          }
        }

        const fromAcc = accounts.find(a => a.id === t.fromAccountId)?.name || 'Source';
        const toAcc = accounts.find(a => a.id === t.toAccountId)?.name || 'Dest';
        const descText = isTransfer ? `${fromAcc} -> ${toAcc}` : (t.description || 'Transaction');

        const row = [
          formatDate(t.date),
          descText,
          t.category || (isTransfer ? 'Transfer' : '-'),
          isActualDebit ? formatPdfAmount(displayAmt) : '-',
          isActualCredit ? formatPdfAmount(displayAmt) : '-',
          formatPdfAmount(runningBalance)
        ];

        if (selectedAccountForPopup.enableMapping) {
          const s = getSettlementStatus(t, transactions || [], tolerance);
          const statusText = s.isSettled 
            ? 'SETTLED' 
            : `UNSETTLED (Diff: ${formatPdfAmount(s.remainingDifference)})`;
          row.push(statusText);
        }

        tableRows.push(row);
      }

      const periodClosing = runningBalance;

      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 595, 75, 'F');

      doc.setTextColor(248, 250, 252);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('ACCOUNT PASSBOOK STATEMENT', 36, 32);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(203, 213, 225);
      doc.text(`Generated on ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`, 36, 48);

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(36, 88, 523, 64, 4, 4, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(36, 88, 523, 64, 4, 4, 'D');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(selectedAccountForPopup.name, 48, 106);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      const accDetails = [
        `Type: ${selectedAccountForPopup.type}`,
        selectedAccountForPopup.institution ? `Institution: ${selectedAccountForPopup.institution}` : null,
        selectedAccountForPopup.accountNumber ? `Account #: •••• ${selectedAccountForPopup.accountNumber.slice(-4)}` : null,
        selectedAccountForPopup.enableMapping ? `Settlement Mapping: Enabled (Disregard: ${formatCurrency(tolerance)})` : null
      ].filter(Boolean).join(' | ');
      doc.text(accDetails, 48, 120);

      doc.text(`Statement Period: ${formatDate(sDate)} to ${formatDate(eDate)}`, 48, 134);

      const kpis = [
        { label: 'OPENING BALANCE (INR)', value: formatPdfAmount(periodOpening), color: [15, 23, 42] },
        { label: 'TOTAL INFLOW (INR)', value: `+${formatPdfAmount(periodCredits)}`, color: [16, 185, 129] },
        { label: 'TOTAL OUTFLOW (INR)', value: `-${formatPdfAmount(periodDebits)}`, color: [239, 68, 68] },
        { label: 'CLOSING BALANCE (INR)', value: formatPdfAmount(periodClosing), color: [217, 119, 6] }
      ];

      const kpiCardWidth = 124;
      kpis.forEach((kpi, idx) => {
        const x = 36 + idx * (kpiCardWidth + 9);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 162, kpiCardWidth, 44, 4, 4, 'FD');

        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.setFont('helvetica', 'bold');
        doc.text(kpi.label, x + 8, 176);

        doc.setFontSize(10);
        doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
        doc.text(kpi.value, x + 8, 192);
      });

      // Table 1: Ledger Table
      autoTable(doc, {
        head: tableHeaders,
        body: tableRows,
        startY: 218,
        margin: { left: 36, right: 36 },
        theme: 'striped',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: { top: 4, bottom: 4, left: 3, right: 3 },
          valign: 'middle',
          overflow: 'linebreak'
        },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left'
        },
        columnStyles: selectedAccountForPopup.enableMapping ? {
          0: { cellWidth: 55 },
          // 1 (Description) is auto-sized
          2: { cellWidth: 65 },
          3: { halign: 'right', cellWidth: 68, textColor: [220, 38, 38] },
          4: { halign: 'right', cellWidth: 68, textColor: [22, 163, 74] },
          5: { halign: 'right', cellWidth: 72, fontStyle: 'bold', textColor: [15, 23, 42] },
          6: { cellWidth: 70, fontSize: 7, halign: 'center' }
        } : {
          0: { cellWidth: 65 },
          // 1 (Description) is auto-sized
          2: { cellWidth: 75 },
          3: { halign: 'right', cellWidth: 75, textColor: [220, 38, 38] },
          4: { halign: 'right', cellWidth: 75, textColor: [22, 163, 74] },
          5: { halign: 'right', cellWidth: 80, fontStyle: 'bold', textColor: [15, 23, 42] }
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        }
      });

      // Table 2: Separate Unsettled Transactions Table
      const accountTransactionsUpToEnd = (transactions || []).filter(t => 
        (t.fromAccountId === selectedAccountForPopup.id || t.toAccountId === selectedAccountForPopup.id) && 
        t.date <= eDate
      );

      const unsettledTxns = accountTransactionsUpToEnd
        .filter(t => {
          const status = getSettlementStatus(t, transactions || [], tolerance);
          return !status.isSettled;
        })
        .sort((a, b) => {
          const dateComp = (a.date || '').localeCompare(b.date || '');
          if (dateComp !== 0) return dateComp;
          const timeComp = (a.time || '00:00').localeCompare(b.time || '00:00');
          if (timeComp !== 0) return timeComp;
          return (a.timestamp || 0) - (b.timestamp || 0);
        });

      let secondStartY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 28 : 250;
      
      if (secondStartY + 110 > doc.internal.pageSize.height - 40) {
        doc.addPage();
        secondStartY = 40;
      }

      if (unsettledTxns.length === 0) {
        doc.setFillColor(240, 253, 244);
        doc.roundedRect(36, secondStartY, 523, 36, 4, 4, 'F');
        doc.setDrawColor(187, 247, 208);
        doc.roundedRect(36, secondStartY, 523, 36, 4, 4, 'D');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(22, 101, 52);
        doc.text('SCHEDULE OF UNSETTLED TRANSACTIONS: ALL SETTLED', 48, secondStartY + 15);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(21, 128, 61);
        doc.text(`All transactions for ${selectedAccountForPopup.name} are fully settled as of ${formatDate(eDate)} (0 pending items).`, 48, secondStartY + 27);
      } else {
        doc.setFillColor(30, 41, 59);
        doc.roundedRect(36, secondStartY, 523, 24, 3, 3, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text('SCHEDULE OF UNSETTLED TRANSACTIONS', 46, secondStartY + 16);

        let unsettledBalance = 0;
        let totalUnsettledDebits = 0;
        let totalUnsettledCredits = 0;

        const unsettledTableRows = unsettledTxns.map((t) => {
          const isDebit = (t.type === 'EXPENSE' && t.fromAccountId === selectedAccountForPopup.id) || (t.type === 'TRANSFER' && t.fromAccountId === selectedAccountForPopup.id);
          const isCredit = (t.type === 'INCOME' && t.toAccountId === selectedAccountForPopup.id) || (t.type === 'TRANSFER' && t.toAccountId === selectedAccountForPopup.id);
          const isTransfer = t.type === 'TRANSFER';
          const amt = Number(t.amount) || 0;

          const isActualCredit = isCredit || (isDebit && amt < 0);
          const isActualDebit = isDebit && amt >= 0;
          const displayAmt = Math.abs(amt);

          if (isActualDebit) {
            totalUnsettledDebits += displayAmt;
            unsettledBalance -= displayAmt;
          } else if (isActualCredit) {
            totalUnsettledCredits += displayAmt;
            unsettledBalance += displayAmt;
          }

          const fromAcc = accounts.find(a => a.id === t.fromAccountId)?.name || 'Source';
          const toAcc = accounts.find(a => a.id === t.toAccountId)?.name || 'Dest';
          const descText = isTransfer ? `${fromAcc} -> ${toAcc}` : (t.description || 'Transaction');

          return [
            formatDate(t.date),
            descText,
            t.category || (isTransfer ? 'Transfer' : '-'),
            isActualDebit ? formatPdfAmount(displayAmt) : '-',
            isActualCredit ? formatPdfAmount(displayAmt) : '-',
            formatPdfAmount(unsettledBalance)
          ];
        });

        doc.setFontSize(8);
        doc.setTextColor(245, 158, 11);
        doc.text(`${unsettledTxns.length} UNSETTLED ITEM${unsettledTxns.length === 1 ? '' : 'S'} | NET BALANCE: INR ${formatPdfAmount(unsettledBalance)}`, 320, secondStartY + 16);

        autoTable(doc, {
          head: [
            ['Date', 'Description', 'Category', 'Debit (INR)', 'Credit (INR)', 'Balance (INR)']
          ],
          body: unsettledTableRows,
          foot: [
            [
              'TOTAL',
              `Total ${unsettledTxns.length} Unsettled Entries`,
              '-',
              formatPdfAmount(totalUnsettledDebits),
              formatPdfAmount(totalUnsettledCredits),
              formatPdfAmount(unsettledBalance)
            ]
          ],
          startY: secondStartY + 30,
          margin: { left: 36, right: 36 },
          theme: 'striped',
          styles: {
            font: 'helvetica',
            fontSize: 8,
            cellPadding: { top: 4, bottom: 4, left: 3, right: 3 },
            valign: 'middle',
            overflow: 'linebreak'
          },
          headStyles: {
            fillColor: [30, 41, 59],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'left'
          },
          footStyles: {
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255],
            fontStyle: 'bold'
          },
          columnStyles: {
            0: { cellWidth: 60 },
            // 1 (Description) is auto-sized
            2: { cellWidth: 70 },
            3: { cellWidth: 72, halign: 'right', textColor: [220, 38, 38] },
            4: { cellWidth: 72, halign: 'right', textColor: [22, 163, 74] },
            5: { cellWidth: 78, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] }
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252]
          }
        });
      }

      const totalPages = (doc as any).internal?.getNumberOfPages ? (doc as any).internal.getNumberOfPages() : 1;
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(`Chuvadi Passbook • Page ${i} of ${totalPages}`, 36, 825);
        doc.text(`Account ID: ${selectedAccountForPopup.id}`, 460, 825);
      }

      const sanitizedName = selectedAccountForPopup.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`${sanitizedName}_Passbook_${sDate}_to_${eDate}.pdf`);
      setShowPdfModal(false);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleUpdateRecoDate = async (newDate: string) => {
    if (!selectedAccountForPopup) return;
    const updated: Account = {
      ...selectedAccountForPopup,
      reconciledDate: newDate,
      updatedAt: Date.now()
    };
    setSelectedAccountForPopup(updated);
    try {
      await onSaveAccount(updated);
    } catch (err) {
      console.error('Failed to update Date of reco:', err);
    }
  };

  const handleSaveAccountPopup = async () => {
    if (!selectedAccountForPopup || !popupAccountName.trim()) return;
    setIsSavingAccountPopup(true);
    try {
      const chosenCat = categoriesList.find(c => (c.id || c.type) === popupAccountCategoryId);
      let chosenType: AccountType = chosenCat ? chosenCat.type : popupAccountType;
      if (popupAccountIsLiability) {
        if (chosenType !== 'CREDIT_CARD' && chosenType !== 'LOAN') {
          chosenType = 'LOAN';
        }
      } else {
        if (chosenType === 'CREDIT_CARD' || chosenType === 'LOAN') {
          chosenType = 'BANK';
        }
      }
      const opNum = parseFloat(popupAccountOpeningBalance) || 0;
      const finalBalance = opNum + netTransactions;

      const updatedAccount: Account = {
        ...selectedAccountForPopup,
        name: popupAccountName.trim(),
        type: chosenType,
        categoryId: popupAccountCategoryId,
        institution: popupAccountInstitution.trim() || undefined,
        accountNumber: popupAccountAccountNumber.trim() || undefined,
        color: popupAccountColor,
        icon: popupAccountIcon,
        openingBalance: opNum,
        balance: finalBalance,
        enableMapping: popupAccountEnableMapping,
        openingBalanceUpdatedAt: Date.now(),
        updatedAt: Date.now()
      };

      await onSaveAccount(updatedAccount);
      setSelectedAccountForPopup(updatedAccount);
      setIsEditingAccountInPopup(false);
    } catch (err) {
      console.error('Failed to update account:', err);
    } finally {
      setIsSavingAccountPopup(false);
    }
  };

  const handleDeleteAccountFromPopup = async () => {
    if (!selectedAccountForPopup || !onDeleteAccount) return;
    if (hasTransactions) {
      return;
    }
    setIsDeletingAccountPopup(true);
    try {
      await onDeleteAccount(selectedAccountForPopup.id);
      handleCloseAccountPopup();
    } catch (err) {
      console.error('Failed to delete account:', err);
    } finally {
      setIsDeletingAccountPopup(false);
    }
  };

  // Handlers for Add Account in Chart of Accounts
  const handleOpenAddAccountModal = (defaultCatId?: string) => {
    const chosenId = defaultCatId || (categoriesList[0] ? (categoriesList[0].id || categoriesList[0].type) : 'BANK');
    const cat = categoriesList.find(c => (c.id || c.type) === chosenId);
    const isLiab = cat ? (cat.type === 'CREDIT_CARD' || cat.type === 'LOAN') : false;
    setNewAccountName('');
    setNewAccountCategoryId(chosenId);
    setNewAccountOpeningBalance('0');
    setNewAccountInstitution('');
    setNewAccountAccountNumber('');
    setNewAccountIcon('none');
    setNewAccountColor(cat?.color || '#0284c7');
    setNewAccountIsLiability(isLiab);
    setNewAccountEnableMapping(false);
    setIsAddAccountModalOpen(true);
  };

  const handleSaveNewAccount = async () => {
    if (!newAccountName.trim()) return;
    setIsSavingNewAccount(true);
    try {
      const chosenCat = categoriesList.find(c => (c.id || c.type) === newAccountCategoryId);
      let chosenType: AccountType = chosenCat ? chosenCat.type : (newAccountIsLiability ? 'LOAN' : 'BANK');
      if (newAccountIsLiability) {
        if (chosenType !== 'CREDIT_CARD' && chosenType !== 'LOAN') {
          chosenType = 'LOAN';
        }
      } else {
        if (chosenType === 'CREDIT_CARD' || chosenType === 'LOAN') {
          chosenType = 'BANK';
        }
      }
      const opNum = parseFloat(newAccountOpeningBalance) || 0;
      const newId = `acc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newAccount: Account = {
        id: newId,
        name: newAccountName.trim(),
        type: chosenType,
        categoryId: newAccountCategoryId,
        openingBalance: opNum,
        balance: opNum,
        institution: newAccountInstitution.trim() || undefined,
        accountNumber: newAccountAccountNumber.trim() || undefined,
        icon: newAccountIcon,
        color: newAccountColor,
        enableMapping: newAccountEnableMapping,
        reconciledDate: undefined,
        openingBalanceUpdatedAt: Date.now(),
        updatedAt: Date.now()
      };
      await onSaveAccount(newAccount);
      setIsAddAccountModalOpen(false);
    } catch (err) {
      console.error('Failed to create new account:', err);
    } finally {
      setIsSavingNewAccount(false);
    }
  };

  // -------------------------------------------------------------
  // Category Heading Pop-up Handlers & Deletion
  // -------------------------------------------------------------
  const handleOpenCategoryPopup = (cat: CategoryDefinition) => {
    setSelectedCategoryForPopup(cat);
    setPopupCategoryName(getCategoryTitle(cat));
    setPopupCategoryParentId(cat.parentId || 'MAIN');
    setPopupCategoryIsLiability(cat.type === 'CREDIT_CARD' || cat.type === 'LOAN');
    setPopupCategoryIconName(cat.iconName || getDefaultIconNameForType(cat.type));
    setPopupCategoryColor(cat.color || '#0284c7');
    setIsEditingCategoryInPopup(false);
  };

  const handleCloseCategoryPopup = () => {
    setSelectedCategoryForPopup(null);
    setIsEditingCategoryInPopup(false);
  };

  // Count accounts tagged to selected category (direct + under any subcategories)
  const popupCategoryAccountsCount = useMemo(() => {
    if (!selectedCategoryForPopup) return 0;
    const catKey = selectedCategoryForPopup.id || selectedCategoryForPopup.type;
    const directCount = (groupedAccounts.get(catKey) || []).length;
    const subCats = categoriesList.filter(c => c.parentId === catKey);
    const subCount = subCats.reduce((acc, sc) => acc + (groupedAccounts.get(sc.id || sc.type) || []).length, 0);
    return directCount + subCount;
  }, [selectedCategoryForPopup, groupedAccounts, categoriesList]);

  const hasCategoryAccounts = popupCategoryAccountsCount > 0;

  const handleSaveCategoryPopup = async () => {
    if (!selectedCategoryForPopup || !popupCategoryName.trim()) return;
    setIsSavingCategoryPopup(true);
    try {
      const origKey = selectedCategoryForPopup.id || selectedCategoryForPopup.type;
      const finalParentId = popupCategoryParentId === 'MAIN' ? undefined : popupCategoryParentId;
      
      let targetType: AccountType = selectedCategoryForPopup.type;
      if (finalParentId) {
        const parent = categoriesList.find(c => (c.id || c.type) === finalParentId);
        if (parent) {
          targetType = parent.type;
        }
      } else {
        // If main category, determine type from the Debt / Liability toggle
        if (popupCategoryIsLiability) {
          targetType = (selectedCategoryForPopup.type === 'CREDIT_CARD' || selectedCategoryForPopup.type === 'LOAN')
            ? selectedCategoryForPopup.type
            : 'LOAN';
        } else {
          targetType = (selectedCategoryForPopup.type === 'CREDIT_CARD' || selectedCategoryForPopup.type === 'LOAN')
            ? 'OTHER'
            : selectedCategoryForPopup.type;
        }
      }

      // 1. Update custom name in dictionary & localStorage
      const updatedNames = {
        ...customCategoryNames,
        [origKey]: popupCategoryName.trim()
      };
      setCustomCategoryNames(updatedNames);
      try {
        localStorage.setItem('chuvadi_custom_category_names', JSON.stringify(updatedNames));
      } catch (e) {
        console.warn('Failed to save to localStorage:', e);
      }

      // 2. Update category in categoriesList
      const updatedList = categoriesList.map(c => {
        if ((c.id || c.type) === origKey) {
          return {
            ...c,
            title: popupCategoryName.trim(),
            type: targetType,
            parentId: finalParentId,
            iconName: popupCategoryIconName,
            color: popupCategoryColor,
            icon: CATEGORY_ICON_MAP[popupCategoryIconName] || getCategoryIcon(targetType)
          };
        }
        return c;
      });
      setCategoriesList(updatedList);

      try {
        localStorage.setItem('chuvadi_custom_categories_list', JSON.stringify(updatedList.map(c => ({
          id: c.id,
          type: c.type,
          title: c.title,
          description: c.description,
          color: c.color,
          iconName: c.iconName,
          isCustom: c.isCustom,
          parentId: c.parentId
        }))));
      } catch (err) {
        console.warn('Failed to persist categories list:', err);
      }

      // 3. If category liability type changed, migrate tagged accounts
      if (selectedCategoryForPopup.type !== targetType) {
        const accountsToMove = groupedAccounts.get(origKey) || [];
        for (const a of accountsToMove) {
          await onSaveAccount({
            ...a,
            type: targetType
          });
        }
      }

      setIsEditingCategoryInPopup(false);
      setSelectedCategoryForPopup(prev => prev ? {
        ...prev,
        title: popupCategoryName.trim(),
        type: targetType,
        parentId: finalParentId,
        iconName: popupCategoryIconName,
        color: popupCategoryColor,
        icon: CATEGORY_ICON_MAP[popupCategoryIconName] || getCategoryIcon(targetType)
      } : null);
    } catch (err) {
      console.error('Failed to save category heading:', err);
    } finally {
      setIsSavingCategoryPopup(false);
    }
  };

  const handleDeleteCategoryFromPopup = () => {
    if (!selectedCategoryForPopup || hasCategoryAccounts) return;
    const catKey = selectedCategoryForPopup.id || selectedCategoryForPopup.type;
    setIsDeletingCategoryPopup(true);
    try {
      const updatedList = categoriesList.filter(c => (c.id || c.type) !== catKey);
      setCategoriesList(updatedList);
      try {
        localStorage.setItem('chuvadi_custom_categories_list', JSON.stringify(updatedList.map(c => ({
          id: c.id,
          type: c.type,
          title: c.title,
          description: c.description,
          color: c.color,
          iconName: c.iconName,
          isCustom: c.isCustom,
          parentId: c.parentId
        }))));
      } catch (err) {
        console.warn('Failed to persist categories list:', err);
      }

      setCustomCategoryNames(prev => {
        const next = { ...prev };
        delete next[catKey];
        try {
          localStorage.setItem('chuvadi_custom_category_names', JSON.stringify(next));
        } catch {}
        return next;
      });

      setSelectedCategoryForPopup(null);
      setIsEditingCategoryInPopup(false);
    } finally {
      setIsDeletingCategoryPopup(false);
    }
  };

  // -------------------------------------------------------------
  // Add Category Modal Handler
  // -------------------------------------------------------------
  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    let finalType: AccountType = newCatIsLiability ? 'LOAN' : 'OTHER';
    let finalParentId: string | undefined = undefined;
    if (newCatParentId !== 'MAIN') {
      finalParentId = newCatParentId;
      const parent = categoriesList.find(c => (c.id || c.type) === newCatParentId);
      if (parent) {
        finalType = parent.type;
      }
    }

    const newCategory: CategoryDefinition = {
      id: `custom_${Date.now()}`,
      type: finalType,
      title: newCatName.trim(),
      description: newCatDesc.trim() || `Category under ${finalParentId ? 'parent' : finalType}`,
      icon: CATEGORY_ICON_MAP[newCatIconName] || getCategoryIcon(finalType),
      iconName: newCatIconName,
      color: newCatColor,
      isCustom: true,
      parentId: finalParentId
    };

    const updated = [...categoriesList, newCategory];
    setCategoriesList(updated);

    try {
      localStorage.setItem('chuvadi_custom_categories_list', JSON.stringify(updated.map(c => ({
        id: c.id,
        type: c.type,
        title: c.title,
        description: c.description,
        color: c.color,
        iconName: c.iconName,
        isCustom: c.isCustom,
        parentId: c.parentId
      }))));
    } catch (err) {
      console.warn('Failed to persist categories list:', err);
    }

    setNewCatName('');
    setNewCatDesc('');
    setNewCatParentId('MAIN');
    setNewCatIsLiability(false);
    setNewCatIconName('Landmark');
    setIsAddCategoryModalOpen(false);
  };

  const showFilterInput = isFilterOpen || !!searchTerm;

  return (
    <div className="space-y-2 sm:space-y-2.5">
      {/* COA Top Header & Summary */}
      <div className="p-2.5 sm:p-3 bg-gradient-to-r from-[#121820] to-[#161f2b] rounded-2xl border border-slate-800 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="text-amber-400 shrink-0" size={18} />
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">Chart of Accounts</h2>
          </div>

          {/* + New Button with Dropdown (in the same line as Chart of Accounts header) */}
          <div className="relative shrink-0">
            <button
              id="coa-new-menu-btn"
              onClick={() => setIsNewMenuOpen(prev => !prev)}
              className="flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 transition active:scale-95"
              aria-haspopup="true"
              aria-expanded={isNewMenuOpen}
            >
              <Plus size={15} strokeWidth={2.5} />
              <span>New</span>
              <ChevronDown 
                size={13} 
                className={`transition-transform duration-200 ${isNewMenuOpen ? 'rotate-180' : ''}`} 
              />
            </button>

            {/* Dropdown Options */}
            {isNewMenuOpen && (
              <>
                <div 
                  className="fixed inset-0 z-20"
                  onClick={() => setIsNewMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-52 bg-[#161d26] border border-slate-700/90 rounded-2xl shadow-2xl z-30 py-1.5 overflow-hidden animate-fadeIn backdrop-blur-md">
                  <button
                    id="coa-add-account-option"
                    onClick={() => {
                      setIsNewMenuOpen(false);
                      handleOpenAddAccountModal();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs text-slate-200 hover:text-amber-300 hover:bg-slate-800/90 transition text-left"
                  >
                    <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
                      <Wallet size={15} />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-100">Add Account</div>
                      <div className="text-[10px] text-slate-400">Bank, card, cash or asset</div>
                    </div>
                  </button>

                  <div className="h-[1px] bg-slate-800 my-1 mx-2" />

                  <button
                    id="coa-add-category-option"
                    onClick={() => {
                      setIsNewMenuOpen(false);
                      setIsAddCategoryModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-xs text-slate-200 hover:text-amber-300 hover:bg-slate-800/90 transition text-left"
                  >
                    <div className="p-1.5 rounded-lg bg-blue-500/15 text-blue-400 shrink-0">
                      <FolderPlus size={15} />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-100">Add Category</div>
                      <div className="text-[10px] text-slate-400">New ledger grouping</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Global Stats Bar */}
        <div className="grid grid-cols-2 gap-2 sm:gap-4 mt-2 pt-2 border-t border-slate-800/80">
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Total Accounts</div>
            <div className="text-base sm:text-lg font-bold text-white font-mono mt-0.5">
              {accounts.length} <span className="text-xs font-normal text-slate-400">active</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-amber-400">Cumulative Net Worth</div>
            <div className="text-base sm:text-lg font-bold text-amber-200 font-mono mt-0.5">
              {formatCurrency(totalBalance)}
            </div>
          </div>
        </div>
      </div>

      {/* 3 Views Selector Bar: Categorised View | Table View | Diagram View */}
      <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
        <div className="inline-flex p-1 bg-[#121820] rounded-2xl border border-slate-800 shadow-sm">
          <button
            type="button"
            id="coa-view-categorised-btn"
            onClick={() => handleViewChange('CATEGORISED')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeView === 'CATEGORISED'
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Layers size={13} />
            <span>Categorised view</span>
          </button>
          <button
            type="button"
            id="coa-view-table-btn"
            onClick={() => handleViewChange('TABLE')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeView === 'TABLE'
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Table size={13} />
            <span>Table view</span>
          </button>
          <button
            type="button"
            id="coa-view-diagram-btn"
            onClick={() => handleViewChange('DIAGRAM')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeView === 'DIAGRAM'
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <GitFork size={13} className="rotate-180" />
            <span>Visual view</span>
          </button>
        </div>
      </div>

      {/* 1. Categorised View */}
      {activeView === 'CATEGORISED' && (
        <>
          {/* Control Row: Three Buttons (Filter, Expand All, Collapse All) or Active Filter Input */}
          {!showFilterInput ? (
        <div className="flex items-center gap-2">
          {/* Filter Button */}
          <button
            id="coa-filter-btn"
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121820] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-semibold transition active:scale-95 shadow-sm"
          >
            <Filter size={13} className="text-amber-400" />
            <span>Filter</span>
          </button>

          {/* Expand All Button */}
          <button
            id="coa-expand-all-btn"
            type="button"
            onClick={expandAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121820] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-semibold transition active:scale-95 shadow-sm"
          >
            <Plus size={13} className="text-slate-400" />
            <span>Expand All</span>
          </button>

          {/* Collapse All Button */}
          <button
            id="coa-collapse-all-btn"
            type="button"
            onClick={collapseAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121820] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-semibold transition active:scale-95 shadow-sm"
          >
            <Minus size={13} className="text-slate-400" />
            <span>Collapse All</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 sm:gap-2 animate-fadeIn">
          {/* Filter Input Box */}
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter accounts by name, category, or institution..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
              className="w-full bg-[#121820] border border-amber-500/80 rounded-xl pl-9 pr-8 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 shadow-inner"
            />
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setIsFilterOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Close filter"
              aria-label="Close filter"
            >
              <X size={14} />
            </button>
          </div>

          {/* Expand All (+ sign alone) */}
          <button
            id="coa-expand-all-icon-btn"
            type="button"
            onClick={expandAll}
            className="w-8 h-8 sm:w-8.5 sm:h-8.5 rounded-xl bg-[#121820] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition active:scale-95 shadow-sm shrink-0 flex items-center justify-center"
            title="Expand All Categories"
            aria-label="Expand All"
          >
            <Plus size={15} strokeWidth={2.5} className="text-amber-400" />
          </button>

          {/* Collapse All (- sign alone) */}
          <button
            id="coa-collapse-all-icon-btn"
            type="button"
            onClick={collapseAll}
            className="w-8 h-8 sm:w-8.5 sm:h-8.5 rounded-xl bg-[#121820] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition active:scale-95 shadow-sm shrink-0 flex items-center justify-center"
            title="Collapse All Categories"
            aria-label="Collapse All"
          >
            <Minus size={15} strokeWidth={2.5} className="text-amber-400" />
          </button>
        </div>
      )}

      {/* Categories Tree (Main Categories & Nested Subcategories) */}
      <div className="space-y-3">
        {mainCategories.map((mainCat) => {
          const mainKey = mainCat.id || mainCat.type;
          const directAccounts = groupedAccounts.get(mainKey) || [];
          const subCats = subCategoriesByParent.get(mainKey) || [];
          const mainHeadingTitle = getCategoryTitle(mainCat);
          const MainIcon = resolveCategoryIcon(mainCat);

          // All accounts under this main category (direct + all subcategories)
          const allAccountsInMain = [...directAccounts];
          subCats.forEach(sc => {
            const scKey = sc.id || sc.type;
            allAccountsInMain.push(...(groupedAccounts.get(scKey) || []));
          });

          // Skip empty categories (do not show categories that have 0 accounts)
          if (allAccountsInMain.length === 0) {
            return null;
          }

          // Filter logic for search
          const filterAcc = (a: Account) => {
            if (!searchTerm) return true;
            const s = searchTerm.toLowerCase();
            return (
              a.name.toLowerCase().includes(s) ||
              (a.institution && a.institution.toLowerCase().includes(s)) ||
              (a.accountNumber && a.accountNumber.includes(s))
            );
          };

          const matchedDirectAccounts = directAccounts.filter(filterAcc);

          // Filter out empty subcategories (0 accounts)
          const nonZeroSubCats = subCats.filter(sc => {
            const scKey = sc.id || sc.type;
            const scAccounts = groupedAccounts.get(scKey) || [];
            return scAccounts.length > 0;
          });

          const matchedSubCats = nonZeroSubCats.map(sc => {
            const scKey = sc.id || sc.type;
            const scAccounts = groupedAccounts.get(scKey) || [];
            const filteredScAccs = scAccounts.filter(filterAcc);
            const scTitleMatches = searchTerm && getCategoryTitle(sc).toLowerCase().includes(searchTerm.toLowerCase());
            return {
              subCat: sc,
              accounts: searchTerm && !scTitleMatches ? filteredScAccs : (searchTerm ? scAccounts : scAccounts),
              hasMatch: !searchTerm || scTitleMatches || filteredScAccs.length > 0
            };
          }).filter(item => item.hasMatch);

          const mainTitleMatches = searchTerm && (
            mainHeadingTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
            mainCat.title.toLowerCase().includes(searchTerm.toLowerCase())
          );

          // If searching, skip if nothing matches
          if (searchTerm && !mainTitleMatches && matchedDirectAccounts.length === 0 && matchedSubCats.length === 0) {
            return null;
          }

          const isCollapsed = !searchTerm && (collapsedCategories[mainKey] ?? true);
          const mainTotal = allAccountsInMain.reduce((sum, a) => sum + (a.balance || 0), 0);

          return (
            <div
              key={mainKey}
              className="bg-[#131922] rounded-2xl sm:rounded-3xl border border-slate-800/90 overflow-hidden shadow-sm transition-all"
            >
              {/* Main Category Header Row */}
              <div
                onClick={() => toggleCategory(mainKey)}
                className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-[#18212c] cursor-pointer transition select-none"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    className="text-slate-400 hover:text-white transition p-0.5"
                    title={isCollapsed ? 'Expand' : 'Collapse'}
                  >
                    {isCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                  </button>

                  <div 
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${mainCat.color}20`, color: mainCat.color }}
                  >
                    <MainIcon size={16} />
                  </div>

                  {/* Main Category Heading (Clicking opens Category Details Popup; NO edit icon on hover) */}
                  <div 
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenCategoryPopup(mainCat);
                    }}
                    className="min-w-0 group/head cursor-pointer"
                    title="Click category heading to view or edit details"
                  >
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-white group-hover/head:text-amber-300 transition truncate">
                        {mainHeadingTitle}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                        {allAccountsInMain.length}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 hidden sm:block truncate">
                      {mainCat.description}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-xs sm:text-sm font-bold text-amber-200 font-mono">
                      {formatCurrency(mainTotal)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Contents under Main Category (Direct Accounts & Nested Subcategories) */}
              {!isCollapsed && (
                <div className="border-t border-slate-800/70 bg-[#0e131a]/60">
                  {/* 1. Direct Accounts under Main Category */}
                  {matchedDirectAccounts.length > 0 && (
                    <div className="divide-y divide-slate-800/40">
                      {matchedDirectAccounts.map((acc) => (
                        <div
                          key={acc.id}
                          onClick={() => handleOpenAccountPopup(acc)}
                          className="p-3 sm:px-4 sm:py-3 flex items-center justify-between gap-3 hover:bg-[#141b24] transition cursor-pointer group select-none"
                          title="Click account to view details, passbook, edit, or delete"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <BankLogo
                              iconId={acc.icon}
                              name={acc.name}
                              institution={acc.institution}
                              size={22}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs sm:text-sm font-semibold text-white group-hover:text-amber-300 transition truncate">
                                  {acc.name}
                                </span>
                              </div>
                              {(acc.institution || acc.accountNumber) && (
                                <div className="text-[10px] text-slate-400 truncate">
                                  {acc.institution || ''}{acc.institution && acc.accountNumber ? ' • ' : ''}{acc.accountNumber ? `•••• ${acc.accountNumber}` : ''}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right min-w-[90px]">
                              <div className="text-xs sm:text-sm font-bold text-amber-100 font-mono">
                                {formatCurrency(acc.balance)}
                              </div>
                            </div>
                            <ChevronRight size={14} className="text-slate-600 group-hover:text-slate-400 transition" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 2. Subcategories under this Main Category */}
                  {matchedSubCats.length > 0 && (
                    <div className="border-t border-slate-800/60 divide-y divide-slate-800/50 bg-[#0a0f16]/80">
                      {matchedSubCats.map(({ subCat, accounts: subAccounts }) => {
                        const subKey = subCat.id || subCat.type;
                        const subTitle = getCategoryTitle(subCat);
                        const SubIcon = resolveCategoryIcon(subCat);
                        const isSubCollapsed = !searchTerm && (collapsedCategories[subKey] ?? true);
                        const subTotal = subAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);

                        return (
                          <div key={subKey} className="transition-all">
                            {/* Subcategory Header */}
                            <div
                              onClick={() => toggleCategory(subKey)}
                              className="px-3 py-2.5 sm:px-4 sm:py-2.5 flex items-center justify-between hover:bg-[#121922] cursor-pointer transition select-none bg-[#0d121b]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  className="text-slate-400 hover:text-white transition p-0.5"
                                  title={isSubCollapsed ? 'Expand subcategory' : 'Collapse subcategory'}
                                >
                                  {isSubCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                                </button>

                                <div 
                                  className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: `${subCat.color}25`, color: subCat.color }}
                                >
                                  <SubIcon size={13} />
                                </div>

                                {/* Subcategory Title (Clicking opens Category Details Popup; NO edit icon on hover) */}
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenCategoryPopup(subCat);
                                  }}
                                  className="min-w-0 group/subhead cursor-pointer flex items-center gap-1.5"
                                  title="Click to view or edit subcategory details"
                                >
                                  <h4 className="text-xs font-bold text-slate-200 group-hover/subhead:text-amber-300 transition truncate">
                                    {subTitle}
                                  </h4>
                                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-semibold bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                                    {subAccounts.length}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <div className="text-right">
                                  <div className="text-xs font-bold text-amber-200/90 font-mono">
                                    {formatCurrency(subTotal)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Subcategory Accounts: Shown further one level down */}
                            {!isSubCollapsed && (
                              <div className="pl-6 sm:pl-9 pr-2 sm:pr-4 py-1 border-t border-slate-800/40 bg-[#070b10] divide-y divide-slate-800/30">
                                {subAccounts.length === 0 ? (
                                  <div className="py-2.5 text-center text-slate-500 text-[11px] italic">
                                    No accounts tagged under this subcategory yet.
                                  </div>
                                ) : (
                                  subAccounts.map((acc) => (
                                    <div
                                      key={acc.id}
                                      onClick={() => handleOpenAccountPopup(acc)}
                                      className="py-2 px-2 sm:px-3 flex items-center justify-between gap-3 hover:bg-[#101722] rounded-xl transition cursor-pointer group select-none"
                                      title="Click account to view details, passbook, edit, or delete"
                                    >
                                      <div className="flex items-center gap-2 min-w-0 flex-1">
                                        <BankLogo
                                          iconId={acc.icon}
                                          name={acc.name}
                                          institution={acc.institution}
                                          size={19}
                                        />
                                        <div className="min-w-0">
                                          <div className="text-xs font-semibold text-white group-hover:text-amber-300 transition truncate">
                                            {acc.name}
                                          </div>
                                          {(acc.institution || acc.accountNumber) && (
                                            <div className="text-[10px] text-slate-500 truncate">
                                              {acc.institution || ''}{acc.institution && acc.accountNumber ? ' • ' : ''}{acc.accountNumber ? `•••• ${acc.accountNumber}` : ''}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0">
                                        <div className="text-right min-w-[80px]">
                                          <div className="text-xs font-bold text-amber-100/90 font-mono">
                                            {formatCurrency(acc.balance)}
                                          </div>
                                        </div>
                                        <ChevronRight size={13} className="text-slate-600 group-hover:text-slate-400 transition" />
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* If no accounts and no subcategories */}
                  {matchedDirectAccounts.length === 0 && matchedSubCats.length === 0 && (
                    <div className="p-4 text-center text-slate-500 text-xs italic">
                      No accounts in this category yet.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Empty state when all categories have 0 accounts */}
        {mainCategories.every(mc => {
          const direct = groupedAccounts.get(mc.id || mc.type) || [];
          const subs = subCategoriesByParent.get(mc.id || mc.type) || [];
          let total = direct.length;
          subs.forEach(s => { total += (groupedAccounts.get(s.id || s.type) || []).length; });
          return total === 0;
        }) && (
          <div className="bg-[#131922] p-8 rounded-2xl border border-slate-800 text-center">
            <Layers className="mx-auto text-slate-600 mb-2" size={32} />
            <p className="text-slate-300 font-semibold text-sm">No accounts created yet</p>
            <p className="text-slate-500 text-xs mt-1">Categories with no accounts are hidden.</p>
            <button
              type="button"
              onClick={() => handleOpenAddAccountModal()}
              className="mt-3.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition"
            >
              + Add New Account
            </button>
          </div>
        )}
      </div>
        </>
      )}

      {/* 2. Table View */}
      {activeView === 'TABLE' && (
        <CoaTableView
          accounts={accounts}
          categoriesList={categoriesList}
          getCategoryTitle={getCategoryTitle}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onOpenAccount={handleOpenAccountPopup}
          onOpenCategory={handleOpenCategoryPopup}
          onOpenNewAccount={() => handleOpenAddAccountModal()}
        />
      )}

      {/* 3. Diagram View */}
      {activeView === 'DIAGRAM' && (
        <CoaDiagramView
          accounts={accounts}
          transactions={transactions}
          categoriesList={categoriesList}
          mainCategories={mainCategories}
          subCategoriesByParent={subCategoriesByParent}
          groupedAccounts={groupedAccounts}
          totalBalance={totalBalance}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          getCategoryTitle={getCategoryTitle}
        />
      )}

      {/* ============================================================= */}
      {/* 0. Add Account Pop-up Modal                                   */}
      {/* ============================================================= */}
      {isAddAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#121820] w-full max-w-lg rounded-2xl sm:rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#161d26] shrink-0 gap-3">
              <div className="text-amber-300 font-bold text-sm sm:text-base flex items-center gap-2">
                <Plus size={16} strokeWidth={2.5} />
                <span>New Account</span>
              </div>
              <button
                type="button"
                onClick={() => setIsAddAccountModalOpen(false)}
                className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
                title="Close"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 max-h-[75vh]">
              {/* Field 1: Account Name */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  required
                  value={newAccountName}
                  onChange={(e) => setNewAccountName(e.target.value)}
                  placeholder="e.g. HDFC Salary, Cash in Hand, SBI Savings"
                  autoFocus
                  className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white focus:outline-none transition shadow-inner"
                />
              </div>

              {/* Field 2: Account Category */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Account Category *
                </label>
                <select
                  value={newAccountCategoryId}
                  onChange={(e) => {
                    const chosenId = e.target.value;
                    setNewAccountCategoryId(chosenId);
                    const c = categoriesList.find(cat => (cat.id || cat.type) === chosenId);
                    if (c) {
                      setNewAccountIsLiability(c.type === 'CREDIT_CARD' || c.type === 'LOAN');
                    }
                  }}
                  className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-white font-medium focus:outline-none cursor-pointer"
                >
                  {categoriesList.map((c) => {
                    const title = getCategoryTitle(c);
                    const isSub = !!c.parentId && c.parentId !== 'MAIN';
                    const isLiab = c.type === 'CREDIT_CARD' || c.type === 'LOAN';
                    return (
                      <option key={c.id || c.type} value={c.id || c.type}>
                        {isSub ? `↳ ${title} (Subcategory)` : title}{isLiab ? ' [Liability]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Field 3: Opening Balance */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Opening Balance (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={newAccountOpeningBalance}
                  onChange={(e) => setNewAccountOpeningBalance(e.target.value)}
                  placeholder="0"
                  className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white font-mono focus:outline-none transition shadow-inner"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Initial ledger balance before any recorded transactions.
                </p>
              </div>

              {/* Current Balance Calculation Preview */}
              <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Calculated Current Balance</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                    Opening ({formatCurrency(parseFloat(newAccountOpeningBalance) || 0)}) + Inflows (₹0) - Outflows (₹0)
                  </div>
                </div>
                <div className="text-sm font-extrabold font-mono text-amber-200">
                  {formatCurrency(parseFloat(newAccountOpeningBalance) || 0)}
                </div>
              </div>

              {/* Field 4: Debt / Liability Account Toggle Card */}
              <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newAccountIsLiability}
                    onChange={(e) => {
                      const newIsLiab = e.target.checked;
                      setNewAccountIsLiability(newIsLiab);
                      const curCat = categoriesList.find(c => (c.id || c.type) === newAccountCategoryId);
                      if (curCat) {
                        const curIsLiab = curCat.type === 'CREDIT_CARD' || curCat.type === 'LOAN';
                        if (newIsLiab && !curIsLiab) {
                          setNewAccountCategoryId('LOAN');
                        } else if (!newIsLiab && curIsLiab) {
                          setNewAccountCategoryId('BANK');
                        }
                      }
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-rose-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-rose-500"
                  />
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-white flex items-center gap-2">
                      <span>This is a Debt / Liability account</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        newAccountIsLiability 
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' 
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}>
                        {newAccountIsLiability ? 'Liability' : 'Asset'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {newAccountIsLiability 
                        ? 'Balances in this account (e.g. credit card dues, loan payable) subtract from your Net Worth.' 
                        : 'Balances in this account add positively to your Total Funds & Net Worth.'}
                    </p>
                  </div>
                </label>
              </div>

              {/* Field: Enable Mapping Option Card */}
              <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newAccountEnableMapping}
                    onChange={(e) => setNewAccountEnableMapping(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-amber-500"
                  />
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-white flex items-center gap-2">
                      <span>Enable mapping</span>
                      {newAccountEnableMapping && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                      When enabled, transactions on this account can be linked to settle against prior unsettled transactions, tracking their settlement status in the passbook.
                    </p>
                  </div>
                </label>
              </div>

              {/* Field 5: Bank / Provider & Last 4 Digits Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Bank / Provider
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. HDFC, SBI"
                    value={newAccountInstitution}
                    onChange={(e) => setNewAccountInstitution(e.target.value)}
                    className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Last 4 Digits
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 4589"
                    maxLength={4}
                    value={newAccountAccountNumber}
                    onChange={(e) => setNewAccountAccountNumber(e.target.value)}
                    className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              {/* Field 6: Bank Logo & Open Source Finance Icon Selection */}
              <div>
                <BankLogoPicker
                  selectedId={newAccountIcon}
                  onSelect={setNewAccountIcon}
                />
              </div>

              {/* Field 7: Card Color Accent */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Card Color Accent
                </label>
                <div className="flex items-center gap-2">
                  {ACCOUNT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setNewAccountColor(c)}
                      className={`w-6 h-6 rounded-full transition-transform ${newAccountColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-70 hover:opacity-100'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 bg-[#161d26] border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsAddAccountModalOpen(false)}
                disabled={isSavingNewAccount}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNewAccount}
                disabled={isSavingNewAccount || !newAccountName.trim()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition disabled:opacity-50"
              >
                <Check size={14} strokeWidth={2.5} />
                <span>{isSavingNewAccount ? 'Creating...' : 'Add Account'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* 1. Account Details & Combined Passbook Preview Pop-up Modal   */}
      {/* ============================================================= */}
      {/* ============================================================= */}
      {/* 1. Account Details & Combined Passbook Full-Screen View       */}
      {/* ============================================================= */}
      {selectedAccountForPopup && isEditingAccountInPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#121820] w-full max-w-lg rounded-2xl sm:rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            {/* Modal Header */}
            <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#161d26] shrink-0 gap-3">
              <div className="text-amber-300 font-bold text-sm sm:text-base flex items-center gap-2">
                <Edit3 size={16} />
                <span>Edit Account</span>
              </div>
              <button 
                type="button"
                onClick={handleCloseAccountPopup} 
                className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
                title="Close"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            {/* Edit Mode Form: Matching Add Account Screen with all options */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 max-h-[75vh]">
              {/* Field 1: Account Name */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  required
                  value={popupAccountName}
                  onChange={(e) => setPopupAccountName(e.target.value)}
                  placeholder="e.g. HDFC Salary, Cash in Hand"
                  autoFocus
                  className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white focus:outline-none transition shadow-inner"
                />
              </div>

              {/* Field 2: Account Category Dropdown */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Account Category
                </label>
                <select
                  value={popupAccountCategoryId}
                  onChange={(e) => {
                    const chosenId = e.target.value;
                    setPopupAccountCategoryId(chosenId);
                    const c = categoriesList.find(cat => (cat.id || cat.type) === chosenId);
                    if (c) {
                      setPopupAccountType(c.type);
                      setPopupAccountIsLiability(c.type === 'CREDIT_CARD' || c.type === 'LOAN');
                    }
                  }}
                  className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-white font-medium focus:outline-none cursor-pointer"
                >
                  {categoriesList.map((c) => {
                    const title = getCategoryTitle(c);
                    const isSub = !!c.parentId && c.parentId !== 'MAIN';
                    const isLiab = c.type === 'CREDIT_CARD' || c.type === 'LOAN';
                    return (
                      <option key={c.id || c.type} value={c.id || c.type}>
                        {isSub ? `↳ ${title} (Subcategory)` : title}{isLiab ? ' [Liability]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Field 3: Opening Balance */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Opening Balance (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={popupAccountOpeningBalance}
                  onChange={(e) => setPopupAccountOpeningBalance(e.target.value)}
                  placeholder="0"
                  className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white font-mono focus:outline-none transition shadow-inner"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Initial ledger balance before any recorded transactions.
                </p>
              </div>

              {/* Current Balance Calculation Preview */}
              <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Calculated Current Balance</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                    Opening ({formatCurrency(parseFloat(popupAccountOpeningBalance) || 0)}) {netTransactions >= 0 ? `+ Inflows (${formatCurrency(netTransactions)})` : `- Outflows (${formatCurrency(Math.abs(netTransactions))})`}
                  </div>
                </div>
                <div className="text-sm font-extrabold font-mono text-amber-200">
                  {formatCurrency(liveEditingCurrentBalance)}
                </div>
              </div>

              {/* Field 4: Debt / Liability Account Toggle Card */}
              <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={popupAccountIsLiability}
                    onChange={(e) => {
                      const newIsLiab = e.target.checked;
                      setPopupAccountIsLiability(newIsLiab);
                      const curCat = categoriesList.find(c => (c.id || c.type) === popupAccountCategoryId);
                      if (curCat) {
                        const curIsLiab = curCat.type === 'CREDIT_CARD' || curCat.type === 'LOAN';
                        if (newIsLiab && !curIsLiab) {
                          setPopupAccountCategoryId('LOAN');
                          setPopupAccountType('LOAN');
                        } else if (!newIsLiab && curIsLiab) {
                          setPopupAccountCategoryId('BANK');
                          setPopupAccountType('BANK');
                        }
                      }
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-rose-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-rose-500"
                  />
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-white flex items-center gap-2">
                      <span>This is a Debt / Liability account</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        popupAccountIsLiability 
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' 
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}>
                        {popupAccountIsLiability ? 'Liability' : 'Asset'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {popupAccountIsLiability 
                        ? 'Balances in this account (e.g. credit card dues, loan payable) subtract from your Net Worth.' 
                        : 'Balances in this account add positively to your Total Funds & Net Worth.'}
                    </p>
                  </div>
                </label>
              </div>

              {/* Field: Enable Mapping Option Card */}
              <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={popupAccountEnableMapping}
                    onChange={(e) => setPopupAccountEnableMapping(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-amber-500"
                  />
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-white flex items-center gap-2">
                      <span>Enable mapping</span>
                      {popupAccountEnableMapping && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                      When enabled, transactions on this account can be linked to settle against prior unsettled transactions, tracking their settlement status in the passbook.
                    </p>
                  </div>
                </label>
              </div>

              {/* Field 5: Bank / Provider & Last 4 Digits Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Bank / Provider
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. HDFC, SBI"
                    value={popupAccountInstitution}
                    onChange={(e) => setPopupAccountInstitution(e.target.value)}
                    className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Last 4 Digits
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 4589"
                    maxLength={4}
                    value={popupAccountAccountNumber}
                    onChange={(e) => setPopupAccountAccountNumber(e.target.value)}
                    className="w-full bg-[#0e131a] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              {/* Field 6: Bank Logo Selection */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Bank / Financial Institution Logo
                </label>
                <BankLogoPicker
                  selectedId={popupAccountIcon}
                  onSelect={setPopupAccountIcon}
                />
              </div>

              {/* Field 7: Card Color Accent */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Card Color Accent
                </label>
                <div className="flex items-center gap-2">
                  {ACCOUNT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setPopupAccountColor(c)}
                      className={`w-6 h-6 rounded-full transition-transform ${popupAccountColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-70 hover:opacity-100'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Edit Mode Footer */}
            <div className="px-4 py-3 bg-[#161d26] border-t border-slate-800 flex items-center justify-between gap-2 shrink-0">
              {onDeleteAccount && !hasTransactions ? (
                <button
                  type="button"
                  onClick={handleDeleteAccountFromPopup}
                  disabled={isDeletingAccountPopup}
                  className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 text-xs font-bold transition"
                  title="Delete this account (0 transactions)"
                >
                  <Trash2 size={16} />
                </button>
              ) : <div />}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPopupAccountName(selectedAccountForPopup.name);
                    setPopupAccountType(selectedAccountForPopup.type);
                    setPopupAccountCategoryId(selectedAccountForPopup.categoryId || selectedAccountForPopup.type);
                    setPopupAccountIcon(selectedAccountForPopup.icon || 'none');
                    setPopupAccountInstitution(selectedAccountForPopup.institution || '');
                    setPopupAccountAccountNumber(selectedAccountForPopup.accountNumber || '');
                    setPopupAccountColor(selectedAccountForPopup.color || '#0284c7');
                    setPopupAccountIsLiability(selectedAccountForPopup.type === 'CREDIT_CARD' || selectedAccountForPopup.type === 'LOAN');
                    setPopupAccountOpeningBalance(String(selectedAccountForPopup.openingBalance ?? (selectedAccountForPopup.balance || 0)));
                    setPopupAccountEnableMapping(!!selectedAccountForPopup.enableMapping);
                    setIsEditingAccountInPopup(false);
                  }}
                  disabled={isSavingAccountPopup}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAccountPopup}
                  disabled={isSavingAccountPopup || !popupAccountName.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition disabled:opacity-50"
                >
                  <Check size={14} strokeWidth={2.5} />
                  <span>{isSavingAccountPopup ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Screen Account Passbook View */}
      {selectedAccountForPopup && !isEditingAccountInPopup && (
        <div className="fixed inset-0 z-50 bg-[#0d1217] w-full h-[100dvh] flex flex-col min-h-0 overflow-hidden animate-fadeIn">
          {/* Full-Screen Header */}
          <div className="px-4 sm:px-8 py-3.5 sm:py-4 border-b border-slate-800 flex items-center justify-between bg-[#161e28] shrink-0 gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BankLogo
                iconId={selectedAccountForPopup.icon}
                name={selectedAccountForPopup.name}
                institution={selectedAccountForPopup.institution}
                size={32}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-white tracking-tight truncate">
                    {selectedAccountForPopup.name}
                  </h2>
                  <span 
                    className="w-2.5 h-2.5 rounded-full shrink-0" 
                    style={{ backgroundColor: selectedAccountForPopup.color || '#0284c7' }} 
                    title={selectedAccountForPopup.type}
                  />
                </div>
                <div className="text-xs text-slate-400 flex items-center gap-2 truncate mt-0.5">
                  <span className="font-semibold text-slate-300">
                    {getCategoryTitle(getCategoryDefinitionByType(selectedAccountForPopup.type))}
                  </span>
                  {selectedAccountForPopup.institution && (
                    <>
                      <span>•</span>
                      <span className="truncate">{selectedAccountForPopup.institution}</span>
                    </>
                  )}
                  {selectedAccountForPopup.accountNumber && (
                    <>
                      <span>•</span>
                      <span className="font-mono">•••• {selectedAccountForPopup.accountNumber.slice(-4)}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Header Action Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {onAddTransaction && (
                <button
                  type="button"
                  onClick={() => onAddTransaction(selectedAccountForPopup)}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition active:scale-95 shadow-sm shadow-amber-500/20 cursor-pointer"
                  title="Add Transaction for this Account"
                >
                  <Plus size={15} strokeWidth={2.5} />
                  <span className="sm:hidden">Add</span>
                  <span className="hidden sm:inline">Add Transaction</span>
                </button>
              )}

              {/* Export as PDF button */}
              <button
                type="button"
                onClick={handleOpenPdfExport}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 hover:text-amber-200 text-xs font-semibold transition active:scale-95 shadow-sm cursor-pointer"
                title="Export Statement as PDF"
              >
                <FileText size={15} />
                <span className="hidden sm:inline">Export as PDF</span>
              </button>

              {/* Export as CSV button (icon-only) */}
              <button
                type="button"
                onClick={handleExportCsv}
                className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 hover:text-emerald-200 transition active:scale-95 shadow-sm cursor-pointer"
                title="Export Statement as CSV"
                aria-label="Export Statement as CSV"
              >
                <FileSpreadsheet size={15} />
              </button>

              {/* Edit Account */}
              <button
                type="button"
                onClick={() => setIsEditingAccountInPopup(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition active:scale-95"
                title="Edit Account Details & Opening Balance"
              >
                <Edit3 size={15} />
                <span className="hidden sm:inline">Edit Account</span>
              </button>

              {/* Delete button (if zero transactions) */}
              {onDeleteAccount && (
                hasTransactions ? (
                  <button
                    type="button"
                    disabled
                    className="p-2 rounded-xl text-slate-600 bg-slate-800/40 border border-slate-800 cursor-not-allowed opacity-40 transition"
                    title={`Cannot delete account: ${selectedAccountTxns.length} transaction entries exist`}
                  >
                    <Trash2 size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDeleteAccountFromPopup}
                    disabled={isDeletingAccountPopup}
                    className="p-2 rounded-xl text-rose-400 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition active:scale-95"
                    title="Delete Account (0 transactions)"
                  >
                    <Trash2 size={16} />
                  </button>
                )
              )}

              {/* Close Full Screen View */}
              <button 
                type="button"
                onClick={handleCloseAccountPopup} 
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition"
                title="Close Passbook"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Side-by-Side Current Balance & Date of Reco Strip */}
          <div className="bg-[#121820] border-b border-slate-800/80 px-4 sm:px-8 py-2 shrink-0 flex items-center gap-2.5 sm:gap-4 overflow-x-auto whitespace-nowrap scrollbar-none">
            {/* Current Balance */}
            <div className="flex items-center gap-2 bg-[#0a0e14] px-3 py-1 rounded-xl border border-amber-500/30 bg-amber-500/5 shrink-0">
              <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider shrink-0">Current Balance:</span>
              <span className="text-sm sm:text-base font-extrabold text-amber-200 font-mono tabular-nums shrink-0">
                {formatCurrency(currentAccountBalance)}
              </span>
            </div>

            {/* Date of Reco (strictly side by side) */}
            <div className="flex items-center gap-2 bg-[#0a0e14] px-3 py-1 rounded-xl border border-slate-800 shrink-0">
              <label htmlFor="account-reco-date" className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider shrink-0">
                Date of Reco:
              </label>
              <input
                id="account-reco-date"
                type="date"
                value={selectedAccountForPopup.reconciledDate || ''}
                onChange={(e) => handleUpdateRecoDate(e.target.value)}
                className="bg-[#121820] hover:bg-[#161f2b] border border-slate-700 rounded-lg px-2 py-0.5 text-xs text-white font-mono focus:outline-none [color-scheme:dark]"
              />
              <button
                type="button"
                onClick={() => handleUpdateRecoDate(getTodayLocalDateString())}
                className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-semibold transition cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>

          {/* Subheader: Search bar, Filter, Sort, and View Mode Toggle */}
          <div className="px-4 sm:px-8 py-2 bg-[#0e141c] border-b border-slate-800/60 flex items-center gap-2 shrink-0 relative">
            <div className="relative flex-1 max-w-sm">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={popupTxnSearch}
                onChange={(e) => setPopupTxnSearch(e.target.value)}
                placeholder="Search description, category, amount..."
                className="w-full bg-[#121820] border border-slate-700/80 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition"
              />
            </div>

            {/* Filter Button & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowPopupFilterMenu(!showPopupFilterMenu);
                  setShowPopupSortMenu(false);
                }}
                title="Filter Transactions"
                aria-label="Filter Transactions"
                className={`p-1.5 rounded-lg border transition cursor-pointer flex items-center gap-1 ${
                  popupFilterType !== 'ALL' || popupFilterStatus !== 'ALL'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                    : 'bg-[#121820] text-slate-400 hover:text-white border-slate-800'
                }`}
              >
                <Filter size={15} />
                {(popupFilterType !== 'ALL' || popupFilterStatus !== 'ALL') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </button>

              {showPopupFilterMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowPopupFilterMenu(false)} 
                  />
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-52 bg-[#121820] border border-slate-700 rounded-xl shadow-2xl p-2.5 z-50 space-y-2 text-xs animate-fadeIn">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                        Transaction Type
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { id: 'ALL', label: 'All' },
                          { id: 'INFLOW', label: 'Inflow (+)' },
                          { id: 'OUTFLOW', label: 'Outflow (-)' },
                          { id: 'TRANSFER', label: 'Transfers' }
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPopupFilterType(opt.id as any);
                              setShowPopupFilterMenu(false);
                            }}
                            className={`px-2 py-1 rounded text-left text-[11px] font-medium transition cursor-pointer ${
                              popupFilterType === opt.id
                                ? 'bg-amber-500/20 text-amber-300 font-bold'
                                : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedAccountForPopup.enableMapping && (
                      <div className="pt-1.5 border-t border-slate-800">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                          Settlement Status
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'ALL', label: 'All' },
                            { id: 'SETTLED', label: 'Settled' },
                            { id: 'UNSETTLED', label: 'Unsettled' }
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setPopupFilterStatus(opt.id as any);
                                setShowPopupFilterMenu(false);
                              }}
                              className={`px-1.5 py-1 rounded text-center text-[10px] font-medium transition cursor-pointer ${
                                popupFilterStatus === opt.id
                                  ? 'bg-amber-500/20 text-amber-300 font-bold'
                                  : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {(popupFilterType !== 'ALL' || popupFilterStatus !== 'ALL') && (
                      <div className="pt-1 border-t border-slate-800 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setPopupFilterType('ALL');
                            setPopupFilterStatus('ALL');
                            setShowPopupFilterMenu(false);
                          }}
                          className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold cursor-pointer py-0.5"
                        >
                          Reset Filters
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Sort Button & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowPopupSortMenu(!showPopupSortMenu);
                  setShowPopupFilterMenu(false);
                }}
                title="Sort Transactions"
                aria-label="Sort Transactions"
                className={`p-1.5 rounded-lg border transition cursor-pointer flex items-center gap-1 ${
                  popupSortBy !== 'DATE_DESC'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                    : 'bg-[#121820] text-slate-400 hover:text-white border-slate-800'
                }`}
              >
                <ArrowUpDown size={15} />
              </button>

              {showPopupSortMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowPopupSortMenu(false)} 
                  />
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-48 bg-[#121820] border border-slate-700 rounded-xl shadow-2xl p-2 z-50 space-y-1 text-xs animate-fadeIn">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                      Sort Entries By
                    </div>
                    {[
                      { id: 'DATE_DESC', label: 'Date: Newest First' },
                      { id: 'DATE_ASC', label: 'Date: Oldest First' },
                      { id: 'AMOUNT_DESC', label: 'Amount: High to Low' },
                      { id: 'AMOUNT_ASC', label: 'Amount: Low to High' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPopupSortBy(opt.id as any);
                          setShowPopupSortMenu(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition cursor-pointer flex items-center justify-between ${
                          popupSortBy === opt.id
                            ? 'bg-amber-500/20 text-amber-300 font-bold'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {popupSortBy === opt.id && <Check size={12} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* View Mode Toggle */}
            {selectedAccountForPopup.enableMapping && (
              <div className="flex items-center gap-1 bg-[#121820] p-1 rounded-xl border border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setPopupPassbookViewMode('chronological')}
                  title="Chronological View"
                  aria-label="Chronological View"
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    popupPassbookViewMode === 'chronological'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Clock size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setPopupPassbookViewMode('mapped')}
                  title="Grouped by Mapping View"
                  aria-label="Grouped by Mapping View"
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    popupPassbookViewMode === 'mapped'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Link2 size={15} />
                </button>
              </div>
            )}
          </div>

          {/* Ledger Entries List */}
          <div 
            className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-4 space-y-2 pb-36 sm:pb-16"
            style={{ 
              touchAction: 'pan-y',
              WebkitOverflowScrolling: 'touch',
              overscrollBehaviorY: 'contain'
            }}
          >
            {filteredPopupTxns.length === 0 ? (
              <div className="py-16 text-center bg-[#121820]/40 rounded-2xl border border-slate-800/80 px-4">
                <BookOpen size={28} className="text-slate-600 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-300">
                  {popupTxnSearch ? 'No matching entries found' : 'No transactions recorded for this account'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {hasTransactions 
                    ? 'Try adjusting your search keywords' 
                    : 'Transactions referencing this account will appear here chronologically.'}
                </p>
              </div>
            ) : popupPassbookViewMode === 'mapped' && selectedAccountForPopup.enableMapping ? (
              /* GROUPED BY MAPPING VIEW */
              <div className="space-y-4">
                {popupMappedGroupsData.groups.map((group) => {
                  const parent = group.parent;
                  const isParentTransfer = parent.type === 'TRANSFER';
                  const isParentDebit = parent.fromAccountId === selectedAccountForPopup.id;
                  const parentTransferStyle = isParentTransfer ? getTransferFlowStyle(parent, accounts, selectedAccountForPopup.id) : null;
                  const parentFromAcc = accounts?.find(a => a.id === parent.fromAccountId)?.name || 'Source Account';
                  const parentToAcc = accounts?.find(a => a.id === parent.toAccountId)?.name || 'Destination Account';
                  const parentRunningBal = popupRunningBalancesMap.get(parent.id);
                  const isSingleSettledGroup = group.status.isSettled && group.settlements.length === 1;

                  return (
                    <div key={parent.id} className="bg-[#121820] rounded-2xl border border-slate-800/90 overflow-hidden shadow-sm">
                      {/* Group Header (Omitted if only one settlement entry and group is settled) */}
                      {!isSingleSettledGroup && (
                        <div className="px-4 py-2.5 bg-[#161d28] border-b border-slate-800/80 flex items-center justify-between text-xs flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Link2 size={13} className="text-amber-400" />
                            <span className="font-bold text-slate-200">Mapped Group</span>
                            {group.status.isSettled ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                                <CheckCircle2 size={11} /> Settled
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full">
                                <Clock size={11} /> Unsettled (Diff: {formatCurrency(group.status.remainingDifference)})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            Settled: <span className="text-emerald-400 font-semibold">{formatCurrency(group.status.totalSettled)}</span> / {formatCurrency(parent.amount)}
                          </div>
                        </div>
                      )}

                      {/* Primary / Parent Transaction */}
                      <div
                        onClick={() => {
                          if (onSelectTxn) onSelectTxn(parent);
                        }}
                        className={`p-3 sm:p-3.5 bg-[#0e141c] hover:bg-slate-800/50 transition flex items-center justify-between gap-3 border-b border-slate-800/50 ${
                          onSelectTxn ? 'cursor-pointer' : ''
                        }`}
                        title={onSelectTxn ? "Click to view transaction dossier" : undefined}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
                              isParentTransfer
                                ? parentTransferStyle?.badgeBgClass
                                : (isParentDebit && parent.amount >= 0)
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-emerald-500/15 text-emerald-400'
                            }`}
                          >
                            {isParentTransfer ? (
                              <ArrowRightLeft size={15} />
                            ) : (isParentDebit && parent.amount >= 0) ? (
                              <ArrowUpRight size={15} />
                            ) : (
                              <ArrowDownLeft size={15} />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              {isParentTransfer ? (
                                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                                  <span className="text-slate-200">{parentFromAcc}</span>
                                  <ArrowRight size={12} className="text-blue-400 shrink-0" />
                                  <span className="text-slate-200">{parentToAcc}</span>
                                </div>
                              ) : (
                                <div className="text-xs font-semibold text-white tracking-tight truncate">
                                  {parent.description || 'Transaction'}
                                </div>
                              )}
                            </div>

                            <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className="font-mono">{formatDate(parent.date)}</span>
                              {(() => {
                                const cat = (parent.category || '').trim();
                                if (!cat || ['EXPENSE', 'INCOME', 'TRANSFER', 'GENERAL'].includes(cat.toUpperCase())) return null;
                                return (
                                  <>
                                    <span>•</span>
                                    <span className="text-amber-300/80 truncate max-w-[150px]">{cat}</span>
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        {/* Amount & Running Balance */}
                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-bold font-mono tabular-nums ${
                              parent.disabled
                                ? 'line-through text-slate-500 opacity-60'
                                : isParentTransfer
                                ? parentTransferStyle?.colorClass
                                : (isParentDebit && parent.amount >= 0)
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {isParentTransfer 
                              ? `${parentTransferStyle?.sign}${formatCurrency(parent.amount)}` 
                              : (isParentDebit && parent.amount >= 0) 
                              ? `-${formatCurrency(parent.amount)}` 
                              : `+${formatCurrency(Math.abs(parent.amount))}`}
                          </div>
                          {parent.disabled && (
                            <span className="inline-block text-[9px] font-bold px-1 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              Disabled
                            </span>
                          )}
                          {parentRunningBal !== undefined && (
                            <div className="text-[11px] font-mono text-slate-400 font-medium tabular-nums mt-0.5">
                              Bal: {formatCurrency(parentRunningBal)}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Settlement Entries Down Below */}
                      {group.settlements.length > 0 ? (
                        <div className={`space-y-2 bg-[#121820] ${isSingleSettledGroup ? 'p-2 sm:p-2.5 pl-4 sm:pl-6' : 'p-3 pl-6 sm:pl-8'}`}>
                          {!isSingleSettledGroup && (
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-1.5">
                              <ArrowDownLeft size={12} className="text-emerald-400" />
                              <span>Settlement Entries ({group.settlements.length})</span>
                            </div>
                          )}
                          {group.settlements.map((child) => {
                            const isChildTransfer = child.type === 'TRANSFER';
                            const isChildDebit = child.fromAccountId === selectedAccountForPopup.id;
                            const childTransferStyle = isChildTransfer ? getTransferFlowStyle(child, accounts, selectedAccountForPopup.id) : null;
                            const childRunningBal = popupRunningBalancesMap.get(child.id);
                            const childFromAcc = accounts?.find(a => a.id === child.fromAccountId)?.name || 'Source Account';
                            const childToAcc = accounts?.find(a => a.id === child.toAccountId)?.name || 'Destination Account';

                            return (
                              <div
                                key={child.id}
                                onClick={() => {
                                  if (onSelectTxn) onSelectTxn(child);
                                }}
                                className={`p-2.5 rounded-xl bg-[#0a0e14] hover:bg-slate-800/60 border border-slate-800/80 flex items-center justify-between gap-3 transition group ${
                                  onSelectTxn ? 'cursor-pointer' : ''
                                }`}
                                title={onSelectTxn ? "Click to view settlement entry" : undefined}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                  <div className="min-w-0">
                                    {isChildTransfer ? (
                                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                                        <span className="text-slate-200">{childFromAcc}</span>
                                        <ArrowRight size={10} className="text-blue-400 shrink-0" />
                                        <span className="text-slate-200">{childToAcc}</span>
                                      </div>
                                    ) : (
                                      <div className="text-xs font-medium text-slate-200 truncate">
                                        {child.description || 'Settlement'}
                                      </div>
                                    )}
                                    <div className="text-[10px] text-slate-500 font-mono mt-0.5 flex items-center gap-1.5">
                                      <span>{formatDate(child.date)}</span>
                                      {(() => {
                                        const cat = (child.category || '').trim();
                                        if (!cat || ['EXPENSE', 'INCOME', 'TRANSFER', 'GENERAL'].includes(cat.toUpperCase())) return null;
                                        return (
                                          <>
                                            <span>•</span>
                                            <span className="text-slate-400 truncate max-w-[120px]">{cat}</span>
                                          </>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div
                                    className={`text-xs font-bold font-mono tabular-nums ${
                                      child.disabled
                                        ? 'line-through text-slate-500 opacity-60'
                                        : isChildTransfer
                                        ? childTransferStyle?.colorClass
                                        : (isChildDebit && child.amount >= 0)
                                        ? 'text-rose-400'
                                        : 'text-emerald-400'
                                    }`}
                                  >
                                    {isChildTransfer 
                                      ? `${childTransferStyle?.sign}${formatCurrency(child.amount)}` 
                                      : (isChildDebit && child.amount >= 0) 
                                      ? `-${formatCurrency(child.amount)}` 
                                      : `+${formatCurrency(Math.abs(child.amount))}`}
                                  </div>
                                  {child.disabled && (
                                    <span className="inline-block text-[9px] font-bold px-1 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                      Disabled
                                    </span>
                                  )}
                                  {childRunningBal !== undefined && (
                                    <div className="text-[10px] font-mono text-slate-500 font-medium tabular-nums mt-0.5">
                                      Bal: {formatCurrency(childRunningBal)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-3 bg-[#121820] text-[11px] text-slate-500 italic pl-6">
                          No settling entries linked yet.
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Unmapped / Other Entries */}
                {popupMappedGroupsData.unmapped.length > 0 && (
                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">
                      Other / Direct Entries ({popupMappedGroupsData.unmapped.length})
                    </div>
                    <div className="bg-[#121820] rounded-2xl border border-slate-800/80 divide-y divide-slate-800/60 overflow-hidden">
                      {popupMappedGroupsData.unmapped.map((txn) => {
                        const isTransfer = txn.type === 'TRANSFER';
                        const isDebit = txn.fromAccountId === selectedAccountForPopup.id;
                        const transferStyle = isTransfer ? getTransferFlowStyle(txn, accounts, selectedAccountForPopup.id) : null;
                        const runningBal = popupRunningBalancesMap.get(txn.id);
                        const fromAcc = accounts?.find(a => a.id === txn.fromAccountId)?.name || 'Source Account';
                        const toAcc = accounts?.find(a => a.id === txn.toAccountId)?.name || 'Destination Account';

                        return (
                          <div
                            key={txn.id}
                            onClick={() => {
                              if (onSelectTxn) onSelectTxn(txn);
                            }}
                            className={`py-3 px-3.5 flex items-center justify-between hover:bg-slate-800/40 transition ${
                              onSelectTxn ? 'cursor-pointer' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
                                  isTransfer
                                    ? transferStyle?.badgeBgClass
                                    : (isDebit && txn.amount >= 0)
                                    ? 'bg-rose-500/15 text-rose-400'
                                    : 'bg-emerald-500/15 text-emerald-400'
                                }`}
                              >
                                {isTransfer ? (
                                  <ArrowRightLeft size={15} />
                                ) : (isDebit && txn.amount >= 0) ? (
                                  <ArrowUpRight size={15} />
                                ) : (
                                  <ArrowDownLeft size={15} />
                                )}
                              </div>
                              <div className="min-w-0">
                                {isTransfer ? (
                                  <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                                    <span className="text-slate-200">{fromAcc}</span>
                                    <ArrowRight size={12} className="text-blue-400 shrink-0" />
                                    <span className="text-slate-200">{toAcc}</span>
                                  </div>
                                ) : (
                                  <div className="text-xs font-semibold text-white tracking-tight truncate">
                                    {txn.description || 'Transaction'}
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
                                  <span className="font-mono">{formatDate(txn.date)}</span>
                                  {(() => {
                                    const cat = (txn.category || '').trim();
                                    if (!cat || ['EXPENSE', 'INCOME', 'TRANSFER', 'GENERAL'].includes(cat.toUpperCase())) return null;
                                    return (
                                      <>
                                        <span>•</span>
                                        <span className="text-amber-300/80 truncate max-w-[150px]">{cat}</span>
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 ml-3">
                              <div
                                className={`text-xs font-bold font-mono tabular-nums ${
                                  txn.disabled
                                    ? 'line-through text-slate-500 opacity-60'
                                    : isTransfer
                                    ? transferStyle?.colorClass
                                    : (isDebit && txn.amount >= 0)
                                    ? 'text-rose-400'
                                    : 'text-emerald-400'
                                }`}
                              >
                                {isTransfer 
                                  ? `${transferStyle?.sign}${formatCurrency(txn.amount)}` 
                                  : (isDebit && txn.amount >= 0) 
                                  ? `-${formatCurrency(txn.amount)}` 
                                  : `+${formatCurrency(Math.abs(txn.amount))}`}
                              </div>
                              {txn.disabled && (
                                <span className="inline-block text-[9px] font-bold px-1 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                  Disabled
                                </span>
                              )}
                              {runningBal !== undefined && (
                                <div className="text-[11px] font-mono text-slate-400 font-medium tabular-nums mt-0.5">
                                  Bal: {formatCurrency(runningBal)}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* CHRONOLOGICAL VIEW */
              filteredPopupTxns.map((t) => {
                const accId = selectedAccountForPopup.id;
                const isTransfer = t.type === 'TRANSFER';
                const isDebit = t.fromAccountId === accId;
                const transferStyle = isTransfer ? getTransferFlowStyle(t, accounts, accId) : null;
                const fromAcc = accounts.find(a => a.id === t.fromAccountId);
                const toAcc = accounts.find(a => a.id === t.toAccountId);
                const fromAccountName = fromAcc?.name || 'Account';
                const toAccountName = toAcc?.name || 'Account';
                const runningBal = popupRunningBalancesMap.get(t.id);

                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      if (onSelectTxn) {
                        onSelectTxn(t);
                      }
                    }}
                    className={`p-3 sm:p-3.5 rounded-xl bg-[#121820] hover:bg-[#16202c] border border-slate-800/80 hover:border-slate-700/90 flex items-center justify-between gap-3 transition shadow-sm ${
                      onSelectTxn ? 'cursor-pointer' : ''
                    }`}
                    title={onSelectTxn ? "Click to view transaction dossier" : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isTransfer
                            ? transferStyle?.badgeBgClass
                            : (isDebit && t.amount >= 0)
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {isTransfer ? (
                          <ArrowRightLeft size={14} />
                        ) : (isDebit && t.amount >= 0) ? (
                          <ArrowUpRight size={14} />
                        ) : (
                          <ArrowDownLeft size={14} />
                        )}
                      </div>

                      <div className="min-w-0">
                        {/* Transaction Title or Transfer Flow */}
                        {isTransfer ? (
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                            <span className="truncate">{fromAccountName}</span>
                            <ArrowRight size={12} className="text-blue-400 shrink-0" />
                            <span className="truncate">{toAccountName}</span>
                          </div>
                        ) : (
                          <div className="text-xs sm:text-sm font-semibold text-slate-200 truncate">
                            {t.description || 'Transaction'}
                          </div>
                        )}

                        {/* Meta Row - without generic expense/income/transfer words */}
                        <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap truncate mt-0.5">
                          <span className="font-mono text-slate-400">{formatDate(t.date)}</span>
                          {(() => {
                            const cat = (t.category || '').trim();
                            if (!cat || ['EXPENSE', 'INCOME', 'TRANSFER', 'GENERAL'].includes(cat.toUpperCase())) return null;
                            return (
                              <>
                                <span>•</span>
                                <span className="text-amber-300/80 truncate max-w-[150px]">{cat}</span>
                              </>
                            );
                          })()}
                          {isTransfer && t.description && (
                            <>
                              <span>•</span>
                              <span className="text-slate-400 truncate italic">"{t.description}"</span>
                            </>
                          )}
                          {selectedAccountForPopup.enableMapping && (
                            <>
                              <span>•</span>
                              {(() => {
                                const s = getSettlementStatus(t, transactions || [], getStoredSettlementTolerance());
                                return s.isSettled ? (
                                  <span className="text-emerald-400 font-medium">Settled</span>
                                ) : (
                                  <span className="text-amber-300 font-medium">Unsettled</span>
                                );
                              })()}
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Amount & Running Balance */}
                    <div className="text-right shrink-0 ml-3">
                      <div
                        className={`text-sm sm:text-base font-bold font-mono tabular-nums ${
                          t.disabled
                            ? 'line-through text-slate-500 opacity-60'
                            : isTransfer 
                            ? transferStyle?.colorClass 
                            : (isDebit && t.amount >= 0) 
                            ? 'text-rose-400' 
                            : 'text-emerald-400'
                        }`}
                      >
                        {isTransfer 
                          ? `${transferStyle?.sign}${formatCurrency(t.amount)}` 
                          : (isDebit && t.amount >= 0) 
                          ? `-${formatCurrency(t.amount)}` 
                          : `+${formatCurrency(Math.abs(t.amount))}`}
                      </div>
                      {t.disabled && (
                        <span className="inline-block text-[9px] font-bold px-1 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                          Disabled
                        </span>
                      )}
                      {runningBal !== undefined && (
                        <div className="text-[11px] font-mono text-slate-400 font-medium tabular-nums mt-0.5">
                          Bal: {formatCurrency(runningBal)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Date Range Modal for PDF Export in ChartOfAccounts */}
      {showPdfModal && selectedAccountForPopup && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#121820] w-full max-w-md rounded-2xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#161e28]">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <FileText size={18} className="text-amber-400" />
                <span>Export Passbook PDF</span>
              </div>
              <button 
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="text-xs text-slate-400">
                Choose the statement period for <span className="font-semibold text-white">{selectedAccountForPopup.name}</span>:
              </div>

              {/* Quick Presets */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'all', label: 'All Time' },
                  { id: 'this_month', label: 'This Month' },
                  { id: 'last_month', label: 'Last Month' },
                  { id: 'last_30_days', label: 'Last 30 Days' },
                  { id: 'this_year', label: 'This Year' },
                  { id: 'custom', label: 'Custom' }
                ].map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => applyDatePreset(p.id as any)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition ${
                      pdfPreset === p.id 
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' 
                        : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom Date Inputs */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={pdfStartDate}
                    onChange={(e) => {
                      setPdfStartDate(e.target.value);
                      setPdfPreset('custom');
                    }}
                    className="w-full bg-[#0a0e14] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={pdfEndDate}
                    onChange={(e) => {
                      setPdfEndDate(e.target.value);
                      setPdfPreset('custom');
                    }}
                    className="w-full bg-[#0a0e14] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none [color-scheme:dark]"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#161e28] border-t border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGeneratePdf}
                disabled={isExportingPdf}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow-md disabled:opacity-50"
              >
                <Download size={14} />
                <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* 2. Category Heading Details & Editing Pop-up Modal             */}
      {/* ============================================================= */}
      {selectedCategoryForPopup && (() => {
        const popupCatKey = selectedCategoryForPopup.id || selectedCategoryForPopup.type;
        const PopupIcon = resolveCategoryIcon(selectedCategoryForPopup);
        const parentCategory = selectedCategoryForPopup.parentId && selectedCategoryForPopup.parentId !== 'MAIN'
          ? categoriesList.find(c => (c.id || c.type) === selectedCategoryForPopup.parentId)
          : null;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
            <div className="bg-[#121820] w-full max-w-md rounded-2xl sm:rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              {/* Modal Header */}
              <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#161d26] shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div 
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ 
                      backgroundColor: `${(isEditingCategoryInPopup ? popupCategoryColor : selectedCategoryForPopup.color) || '#0284c7'}25`, 
                      color: (isEditingCategoryInPopup ? popupCategoryColor : selectedCategoryForPopup.color) || '#0284c7' 
                    }}
                  >
                    {isEditingCategoryInPopup ? (
                      (() => {
                        const CurIcon = CATEGORY_ICON_MAP[popupCategoryIconName] || PopupIcon;
                        return <CurIcon size={16} />;
                      })()
                    ) : (
                      <PopupIcon size={16} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm sm:text-base font-bold text-white truncate block">
                      {isEditingCategoryInPopup ? 'Edit Category Heading' : getCategoryTitle(selectedCategoryForPopup)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {parentCategory ? `Subcategory under ${getCategoryTitle(parentCategory)}` : 'Main Category'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isEditingCategoryInPopup && (
                    <>
                      {/* Edit icon */}
                      <button
                        type="button"
                        onClick={() => setIsEditingCategoryInPopup(true)}
                        className="p-1.5 sm:p-2 rounded-xl text-amber-400 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition active:scale-95"
                        title="Edit Category Details"
                        aria-label="Edit Category"
                      >
                        <Edit3 size={15} />
                      </button>

                      {/* Delete icon - disabled if accounts are tagged to it */}
                      {hasCategoryAccounts ? (
                        <button
                          type="button"
                          disabled
                          className="p-1.5 sm:p-2 rounded-xl text-slate-600 bg-slate-800/40 border border-slate-800 cursor-not-allowed opacity-40 transition"
                          title={`Cannot delete category: ${popupCategoryAccountsCount} account${popupCategoryAccountsCount === 1 ? '' : 's'} tagged to it`}
                          aria-label="Cannot delete category with tagged accounts"
                        >
                          <Trash2 size={15} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleDeleteCategoryFromPopup}
                          disabled={isDeletingCategoryPopup}
                          className="p-1.5 sm:p-2 rounded-xl text-rose-400 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition active:scale-95"
                          title="Delete Category (0 accounts tagged)"
                          aria-label="Delete Category"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </>
                  )}

                  {/* Close icon alone */}
                  <button 
                    type="button"
                    onClick={handleCloseCategoryPopup} 
                    className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
                    title="Close"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 flex-1">
                {isEditingCategoryInPopup ? (
                  <>
                    {/* Field 1: Category Name */}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Category Heading Name
                      </label>
                      <input
                        type="text"
                        value={popupCategoryName}
                        onChange={(e) => setPopupCategoryName(e.target.value)}
                        placeholder="e.g. Primary Bank Accounts"
                        autoFocus
                        className="w-full bg-[#0a0e14] border border-amber-500 rounded-xl px-3 py-2 text-sm text-white font-medium focus:outline-none shadow-inner"
                      />
                    </div>

                    {/* Field 2: Category Hierarchy / Parent Category */}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Category Level / Parent
                      </label>
                      <select
                        value={popupCategoryParentId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPopupCategoryParentId(val);
                        }}
                        className="w-full bg-[#0a0e14] border border-amber-500 rounded-xl px-3 py-2 text-sm text-white font-medium focus:outline-none cursor-pointer"
                      >
                        <option value="MAIN">Main category</option>
                        <optgroup label="Show under existing category">
                          {categoriesList
                            .filter(c => (c.id || c.type) !== popupCatKey)
                            .map((c) => {
                              const title = getCategoryTitle(c);
                              const isSub = !!c.parentId && c.parentId !== 'MAIN';
                              return (
                                <option key={c.id || c.type} value={c.id || c.type}>
                                  {isSub ? `↳ ${title} (Subcategory)` : title}
                                </option>
                              );
                            })}
                        </optgroup>
                      </select>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {popupCategoryParentId === 'MAIN'
                          ? 'This category will appear at the root level as a main category.'
                          : 'This category and its accounts will be nested under the chosen category.'}
                      </p>
                    </div>

                    {/* Debt / Liability Toggle (Only if Main category) */}
                    {popupCategoryParentId === 'MAIN' && (
                      <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800">
                        <label className="flex items-start gap-3 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={popupCategoryIsLiability}
                            onChange={(e) => setPopupCategoryIsLiability(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-rose-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-rose-500"
                          />
                          <div className="flex-1">
                            <div className="text-xs font-semibold text-white flex items-center gap-2">
                              <span>This is a Debt / Liability category</span>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                                popupCategoryIsLiability 
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' 
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}>
                                {popupCategoryIsLiability ? 'Liability / Owed' : 'Asset / Wealth'}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {popupCategoryIsLiability
                                ? 'Account balances in this category (like Credit Cards or Loans) will subtract from your Total Funds & Net Worth.'
                                : 'Account balances in this category (like Banks, Cash, Investments, Receivables) add positively to your Net Worth.'}
                            </p>
                          </div>
                        </label>
                      </div>
                    )}

                    {/* Field 3: Category Icon Selection */}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Category Icon
                      </label>
                      {renderCategoryIconPicker(popupCategoryIconName, setPopupCategoryIconName)}
                    </div>

                    {/* Field 4: Color Tag */}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Color Theme
                      </label>
                      <div className="flex items-center gap-2 flex-wrap">
                        {['#0284c7', '#10b981', '#f43f5e', '#8b5cf6', '#ea580c', '#06b6d4', '#eab308', '#64748b'].map((clr) => (
                          <button
                            type="button"
                            key={clr}
                            onClick={() => setPopupCategoryColor(clr)}
                            className={`w-6 h-6 rounded-full border-2 transition ${
                              popupCategoryColor === clr ? 'border-white scale-110 shadow-lg' : 'border-transparent hover:scale-105'
                            }`}
                            style={{ backgroundColor: clr }}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  /* Read-Only Category Details View */
                  <>
                    {/* Compact Details Grid */}
                    <div className="p-3 bg-[#0a0e14] rounded-2xl border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Position:</span>
                        <span className="font-semibold text-white">
                          {parentCategory ? `Subcategory of ${getCategoryTitle(parentCategory)}` : 'Main Category'}
                        </span>
                      </div>
                      <div className="h-[1px] bg-slate-800/80" />
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Category Nature:</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold border ${
                          selectedCategoryForPopup.type === 'CREDIT_CARD' || selectedCategoryForPopup.type === 'LOAN'
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                            : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {selectedCategoryForPopup.type === 'CREDIT_CARD' || selectedCategoryForPopup.type === 'LOAN'
                            ? 'Debt / Liability'
                            : 'Asset / Wealth'}
                        </span>
                      </div>
                      <div className="h-[1px] bg-slate-800/80" />
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Tagged Accounts:</span>
                        <span className="font-mono font-bold text-white">
                          {popupCategoryAccountsCount} account{popupCategoryAccountsCount === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    {selectedCategoryForPopup.description && (
                      <div className="text-xs text-slate-400 italic px-1">
                        "{selectedCategoryForPopup.description}"
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Modal Actions */}
              {isEditingCategoryInPopup && (
                <div className="px-4 py-3 bg-[#161d26] border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPopupCategoryName(getCategoryTitle(selectedCategoryForPopup));
                      setPopupCategoryParentId(selectedCategoryForPopup.parentId || 'MAIN');
                      setPopupCategoryIsLiability(selectedCategoryForPopup.type === 'CREDIT_CARD' || selectedCategoryForPopup.type === 'LOAN');
                      setPopupCategoryIconName(selectedCategoryForPopup.iconName || getDefaultIconNameForType(selectedCategoryForPopup.type));
                      setPopupCategoryColor(selectedCategoryForPopup.color || '#0284c7');
                      setIsEditingCategoryInPopup(false);
                    }}
                    disabled={isSavingCategoryPopup}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCategoryPopup}
                    disabled={isSavingCategoryPopup || !popupCategoryName.trim()}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition disabled:opacity-50"
                  >
                    <Check size={14} strokeWidth={2.5} />
                    <span>{isSavingCategoryPopup ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ============================================================= */}
      {/* 3. Add Category Modal (from "+ New" -> "Add Category")         */}
      {/* ============================================================= */}
      {isAddCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#121820] w-full max-w-md rounded-2xl sm:rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#161d26] shrink-0">
              <div className="text-amber-300 font-bold text-sm sm:text-base flex items-center gap-2">
                <FolderPlus size={17} />
                <span>Create New Category</span>
              </div>
              <button 
                type="button"
                onClick={() => setIsAddCategoryModalOpen(false)} 
                className="p-1 rounded-full text-slate-400 hover:text-white"
                title="Close"
              >
                <X size={17} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateCategory} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 flex-1">
              {/* Category Name */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Mutual Funds & SIPs"
                  autoFocus
                  className="w-full bg-[#0a0e14] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white font-medium focus:outline-none"
                />
              </div>

              {/* Category Level: Main category OR an existing category */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Category Level / Parent *
                </label>
                <select
                  value={newCatParentId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewCatParentId(val);
                  }}
                  className="w-full bg-[#0a0e14] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white font-medium focus:outline-none cursor-pointer"
                >
                  <option value="MAIN">Main category</option>
                  <optgroup label="Show under existing category">
                    {categoriesList.map((c) => {
                      const title = getCategoryTitle(c);
                      const isSub = !!c.parentId && c.parentId !== 'MAIN';
                      return (
                        <option key={c.id || c.type} value={c.id || c.type}>
                          {isSub ? `↳ ${title} (Subcategory)` : title}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  {newCatParentId === 'MAIN'
                    ? 'Shown as a top-level category on the main screen.'
                    : 'Shown under the chosen category; accounts inside will be one level further down.'}
                </p>
              </div>

              {/* Debt / Liability Toggle (If Main category) */}
              {newCatParentId === 'MAIN' && (
                <div className="p-3 bg-[#0a0e14] rounded-xl border border-slate-800">
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newCatIsLiability}
                      onChange={(e) => setNewCatIsLiability(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-rose-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-rose-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-semibold text-white flex items-center gap-2">
                        <span>This is a Debt / Liability category</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                          newCatIsLiability 
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' 
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}>
                          {newCatIsLiability ? 'Liability / Owed' : 'Asset / Wealth'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {newCatIsLiability
                          ? 'Balances in this category (e.g. Credit Cards, Loans, Payables) subtract from your Total Funds & Net Worth.'
                          : 'Balances in this category (e.g. Bank accounts, Cash, Investments, Receivables) add positively to your Net Worth.'}
                      </p>
                    </div>
                  </label>
                </div>
              )}

              {/* Icon Selection */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Select Icon
                </label>
                {renderCategoryIconPicker(newCatIconName, setNewCatIconName)}
              </div>

              {/* Description */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="e.g. Long-term equity and debt mutual funds"
                  className="w-full bg-[#0a0e14] border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
              </div>

              {/* Color Selection */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Color Tag
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {['#0284c7', '#10b981', '#f43f5e', '#8b5cf6', '#ea580c', '#06b6d4', '#eab308', '#64748b'].map((clr) => (
                    <button
                      type="button"
                      key={clr}
                      onClick={() => setNewCatColor(clr)}
                      className={`w-6 h-6 rounded-full border-2 transition ${
                        newCatColor === clr ? 'border-white scale-110 shadow-lg' : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: clr }}
                    />
                  ))}
                </div>
              </div>

              {/* Form Actions */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddCategoryModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newCatName.trim()}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition disabled:opacity-50"
                >
                  <Plus size={14} strokeWidth={2.5} />
                  <span>Create Category</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
