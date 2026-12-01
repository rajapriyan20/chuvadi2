import type { Transaction } from '../types';

export const DEFAULT_SETTLEMENT_TOLERANCE = 10; // Default ₹10 INR

/**
 * Retrieve user-configured settlement disregard threshold from localStorage
 */
export const getStoredSettlementTolerance = (): number => {
  try {
    const raw = localStorage.getItem('chuvadi_settlement_tolerance');
    if (raw !== null && !isNaN(Number(raw))) {
      const val = Number(raw);
      return val >= 0 ? val : DEFAULT_SETTLEMENT_TOLERANCE;
    }
  } catch {}
  return DEFAULT_SETTLEMENT_TOLERANCE;
};

/**
 * Save user-configured settlement disregard threshold to localStorage
 */
export const saveStoredSettlementTolerance = (val: number): void => {
  try {
    const safeVal = Math.max(0, isNaN(val) ? DEFAULT_SETTLEMENT_TOLERANCE : val);
    localStorage.setItem('chuvadi_settlement_tolerance', String(safeVal));
    window.dispatchEvent(new Event('settlement_tolerance_updated'));
  } catch {}
};

/**
 * Returns normalized target transaction IDs that `txn` maps to.
 * Supports both legacy single `mappedTransactionId` and multi-select `mappedTransactionIds`.
 */
export const getMappedTransactionIds = (
  txn?: Pick<Transaction, 'mappedTransactionId' | 'mappedTransactionIds'> | null
): string[] => {
  if (!txn) return [];
  const ids: string[] = [];
  if (Array.isArray(txn.mappedTransactionIds)) {
    for (const id of txn.mappedTransactionIds) {
      if (typeof id === 'string' && id.trim() && !ids.includes(id)) {
        ids.push(id);
      }
    }
  }
  if (
    typeof txn.mappedTransactionId === 'string' &&
    txn.mappedTransactionId.trim() &&
    !ids.includes(txn.mappedTransactionId)
  ) {
    ids.push(txn.mappedTransactionId);
  }
  return ids;
};

export interface SettlementStatusInfo {
  isSettled: boolean;
  remainingDifference: number;
  totalSettled: number;
  primaryTotal: number;
  isChildSettlement: boolean;
  parentTxn?: Transaction;
  parentTxns: Transaction[];
  childTxns: Transaction[];
}

interface ClusterResolution {
  clusterNodes: Transaction[];
  primaryNodes: Transaction[];
  settlingNodes: Transaction[];
}

const resolveConnectedCluster = (
  startTxn: Transaction,
  allTxns: Transaction[]
): ClusterResolution => {
  const txnMap = new Map<string, Transaction>();
  for (const t of allTxns) {
    txnMap.set(t.id, t);
  }
  if (!txnMap.has(startTxn.id)) {
    txnMap.set(startTxn.id, startTxn);
  }

  // Build undirected adjacency map from mapping edges
  const adj = new Map<string, Set<string>>();
  const addEdge = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  for (const t of txnMap.values()) {
    const targets = getMappedTransactionIds(t);
    for (const targetId of targets) {
      if (txnMap.has(targetId)) {
        addEdge(t.id, targetId);
      }
    }
  }

  // BFS to find connected component containing startTxn
  const visited = new Set<string>([startTxn.id]);
  const queue: string[] = [startTxn.id];
  const clusterNodes: Transaction[] = [];

  while (queue.length > 0) {
    const currId = queue.shift()!;
    const currTxn = txnMap.get(currId);
    if (currTxn) {
      clusterNodes.push(currTxn);
    }
    const neighbors = adj.get(currId);
    if (neighbors) {
      for (const nextId of neighbors) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
  }

  const primaryNodes: Transaction[] = [];
  const settlingNodes: Transaction[] = [];
  for (const node of clusterNodes) {
    if (getMappedTransactionIds(node).length > 0) {
      settlingNodes.push(node);
    } else {
      primaryNodes.push(node);
    }
  }

  return { clusterNodes, primaryNodes, settlingNodes };
};

/**
 * Calculate settlement status for a transaction within an account (supports 1:N, N:1, and M:N mapping)
 */
export const getSettlementStatus = (
  txn: Transaction,
  allTxns: Transaction[],
  tolerance: number = getStoredSettlementTolerance()
): SettlementStatusInfo => {
  const ownMappedIds = getMappedTransactionIds(txn);
  const isChild = ownMappedIds.length > 0;
  const { primaryNodes, settlingNodes } = resolveConnectedCluster(txn, allTxns);

  // Orphan mapping (all referenced parent IDs were deleted)
  if (isChild && primaryNodes.length === 0) {
    return {
      isSettled: true,
      remainingDifference: 0,
      totalSettled: Number(txn.amount) || 0,
      primaryTotal: Number(txn.amount) || 0,
      isChildSettlement: true,
      parentTxns: [],
      childTxns: []
    };
  }

  // Linked cluster (has at least 1 primary and 1 settling transaction)
  if (primaryNodes.length > 0 && settlingNodes.length > 0) {
    const activePrimaries = primaryNodes.filter((n) => !n.disabled);
    const activeSettling = settlingNodes.filter((n) => !n.disabled);

    const primaryTotal = activePrimaries.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalSettled = activeSettling.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const diff = Math.abs(primaryTotal - totalSettled);
    const isSettled = totalSettled > 0 && diff <= tolerance;

    const directParents = isChild
      ? ownMappedIds
          .map((id) => allTxns.find((t) => t.id === id))
          .filter((t): t is Transaction => Boolean(t))
      : primaryNodes;

    return {
      isSettled,
      remainingDifference: diff,
      totalSettled,
      primaryTotal,
      isChildSettlement: isChild,
      parentTxn: directParents[0],
      parentTxns: directParents,
      childTxns: isChild ? [] : settlingNodes
    };
  }

  // Standalone transaction (no mapping links)
  const amt = Math.abs(Number(txn.amount) || 0);
  const isSettled = amt <= tolerance;

  return {
    isSettled,
    remainingDifference: amt,
    totalSettled: 0,
    primaryTotal: amt,
    isChildSettlement: false,
    parentTxns: [],
    childTxns: []
  };
};

export interface UnsettledTransactionItem extends Transaction {
  remainingDifference: number;
  totalSettled: number;
}

/**
 * Get list of unsettled transactions for an account whose difference exceeds the tolerance threshold
 */
export const getUnsettledTransactionsForAccount = (
  accountId: string,
  allTxns: Transaction[],
  tolerance: number = getStoredSettlementTolerance(),
  excludeTxnId?: string
): UnsettledTransactionItem[] => {
  if (!accountId) return [];

  // Find all primary transactions that touched this account (excluding disabled and child-mapped)
  const accountTxns = allTxns.filter(
    (t) =>
      !t.disabled &&
      (t.fromAccountId === accountId || t.toAccountId === accountId) &&
      t.id !== excludeTxnId &&
      getMappedTransactionIds(t).length === 0
  );

  const unsettledList: UnsettledTransactionItem[] = [];

  for (const t of accountTxns) {
    const status = getSettlementStatus(t, allTxns, tolerance);
    if (!status.isSettled && status.remainingDifference > tolerance) {
      unsettledList.push({
        ...t,
        remainingDifference: status.remainingDifference,
        totalSettled: status.totalSettled
      });
    }
  }

  // Sort by date descending
  return unsettledList.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
};

export interface MappedPassbookGroup {
  id: string;
  parents: Transaction[];
  settlements: Transaction[];
  status: SettlementStatusInfo;
}

/**
 * Groups account transactions into linked settlement clusters (supporting 1:N and N:1) and unmapped entries.
 */
export const buildMappedGroupsForPassbook = (
  accountTxns: Transaction[],
  allTxns: Transaction[],
  tolerance: number = getStoredSettlementTolerance()
): { groups: MappedPassbookGroup[]; unmapped: Transaction[] } => {
  const processedIds = new Set<string>();
  const groups: MappedPassbookGroup[] = [];
  const unmapped: Transaction[] = [];

  const sortAsc = (list: Transaction[]) =>
    [...list].sort((a, b) => {
      const dateComp = (a.date || '').localeCompare(b.date || '');
      if (dateComp !== 0) return dateComp;
      return (a.time || '00:00').localeCompare(b.time || '00:00');
    });

  for (const t of accountTxns) {
    if (processedIds.has(t.id)) continue;

    const { clusterNodes, primaryNodes, settlingNodes } = resolveConnectedCluster(t, allTxns);
    if (primaryNodes.length > 0 && settlingNodes.length > 0) {
      clusterNodes.forEach((n) => processedIds.add(n.id));
      const sortedParents = sortAsc(primaryNodes);
      const sortedSettlements = sortAsc(settlingNodes);
      groups.push({
        id: sortedParents.map((p) => p.id).join('_'),
        parents: sortedParents,
        settlements: sortedSettlements,
        status: getSettlementStatus(sortedParents[0], allTxns, tolerance)
      });
    } else {
      processedIds.add(t.id);
      unmapped.push(t);
    }
  }

  return { groups, unmapped };
};
