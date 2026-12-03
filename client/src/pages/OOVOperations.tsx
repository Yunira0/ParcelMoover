import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  Download,
  Printer,
  Search,
  X,
} from 'lucide-react';
import Table from '../components/Table';
import Button from '../components/Button';
import StatusChip from '../components/StatusChip';
import SegmentedTabs from '../components/SegmentedTabs';
import { StageTicketsButton, StageTicketsPanel, TICKETS_TAB, type TicketsTab } from '../components/operations/StageTickets';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import QuickRemarkPopup from '../components/QuickRemarkPopup';
import TransitManifestPanel from '../components/TransitManifestPanel';
import SearchableSelect from '../components/SearchableSelect';
import {
  bulkUpdateOrderStatus,
  getOrders,
  getStatusCounts,
  subscribeToOrderStatusChanged,
  MAX_ORDER_PAGE_SIZE,
  type Order,
  type OrdersPageMeta,
  type ParcelStatus,
} from '../services/orders.service';
import { downloadExcel } from '../utils/excel';
import { handoffToNcm } from '../services/ncm.service';
import { handoffParcelsToUpaya } from '../services/upaya.service';
import { addOrdersToBranchManifest } from '../services/transitManifests.service';
import type { Branch } from '../services/branchTracking.service';
import { listBranches } from '../queries/lookups';
import { toBsDate, toBsDateTimeCell } from '../utils/nepaliDate';
import { STATUS_TIMELINE_HEADERS, getOrderStatusTone, statusTimelineCells } from '../utils/orderStatus';
import { printLabels } from '../utils/printLabels';
import { commitScannedTerm, handleScannerPaste } from '../utils/scannerInput';
import { useCursorPagination } from '../hooks/useCursorPagination';
import './OOVOperations.css';
import ReceiverPhones from '../components/ReceiverPhones';
import { Toast } from '../components/toast';

type OOVTab = 'oov' | 'dispatched';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;
// NCM and Upaya deliberately accept no more than 100 creates per request.
// Keep every transport request below that boundary, but let ops select far
// more rows: batches are submitted one after another so a large handoff cannot
// swamp a partner API or leave the browser waiting on one very long request.
const STATUS_UPDATE_BATCH_SIZE = 100;

const TAB_LABELS: Record<OOVTab, string> = {
  oov: 'Transit',
  dispatched: 'In Transit',
};

const TAB_STATUSES: Record<OOVTab, ParcelStatus[]> = {
  oov: ['oov'],
  dispatched: ['dispatched'],
};

const STATUS_LABELS: Record<ParcelStatus, string> = {
  pickup_ordered: 'Pickup Ordered',
  rider_assigned: 'Rider Assigned',
  picked_up: 'Pickup Completed',
  arrived: 'Arrived at Origin',
  ready_to_deliver: 'Ready to Deliver',
  sent_for_delivery: 'Sent for Delivery',
  oov: 'Transit',
  dispatched: 'In Transit',
  arrived_at_branch: 'Arrived at Destination',
  hold: 'Hold',
  loss_and_damage: 'Loss and Damage',
  delivered: 'Delivered',
  partially_delivered: 'Partially Delivered',
  failed_pickup: 'Failed Pickup',
  failed_delivery: 'Failed Delivery',
  cancelled: 'Cancelled',
  follow_up: 'Follow Up',
  ready_to_return: 'Ready to Return',
  sent_to_vendor: 'Sent to Vendor',
  returned_to_vendor: 'Returned to Vendor',
};

const STATUS_TRANSITIONS: Record<ParcelStatus, ParcelStatus[]> = {
  pickup_ordered: ['rider_assigned', 'cancelled'],
  rider_assigned: ['picked_up', 'failed_pickup', 'cancelled'],
  picked_up: ['arrived'],
  arrived: ['ready_to_deliver', 'oov'],
  dispatched: ['arrived_at_branch'],
  arrived_at_branch: ['ready_to_deliver'],
  ready_to_deliver: ['sent_for_delivery', 'hold'],
  sent_for_delivery: ['delivered', 'partially_delivered', 'failed_delivery'],
  oov: ['dispatched', 'hold'],
  hold: ['ready_to_deliver', 'oov', 'loss_and_damage'],
  delivered: [],
  partially_delivered: ['ready_to_deliver', 'follow_up', 'ready_to_return'],
  failed_pickup: ['pickup_ordered', 'cancelled'],
  failed_delivery: ['ready_to_deliver', 'follow_up', 'ready_to_return'],
  cancelled: [],
  loss_and_damage: ['ready_to_deliver', 'arrived_at_branch'],
  follow_up: ['ready_to_deliver', 'ready_to_return'],
  ready_to_return: [],
  sent_to_vendor: [],
  returned_to_vendor: [],
};

const createEmptySelections = (): Record<OOVTab, Map<string, Order>> => ({
  oov: new Map(),
  dispatched: new Map(),
});

const formatMoney = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 0 });

// Cancelling or failing an order requires a reason remark.
const REASON_REQUIRED_STATUSES: ParcelStatus[] = ['cancelled', 'failed_pickup', 'failed_delivery'];

const matchesSearchTerm = (order: Order, term: string) => {
  const t = term.toLowerCase();
  return order.trackingId.toLowerCase() === t || `#${order.orderNumber}` === t || String(order.orderNumber) === t;
};

const tabForStatus = (status: ParcelStatus): OOVTab | undefined =>
  (Object.keys(TAB_STATUSES) as OOVTab[]).find(tab => TAB_STATUSES[tab].includes(status));

// A searched id that isn't in the current tab: `order` is where it actually
// sits, or undefined when it doesn't exist at all.
interface OutsideTabMatch {
  term: string;
  order?: Order;
}

const OOVOperations: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [meta, setMeta] = useState<OrdersPageMeta | null>(null);
  const [activeTab, setActiveTab] = useState<OOVTab>(() => {
    const fromUrl = searchParams.get('tab');
    return fromUrl && fromUrl in TAB_LABELS ? (fromUrl as OOVTab) : 'oov';
  });
  // The tab bar carries two extra views for transit manifests, sitting between
  // the two parcel tabs. Only 'oov'/'dispatched' drive the parcel table below.
  const [view, setView] = useState<'oov' | 'open_manifest' | 'received' | 'dispatched' | TicketsTab>(() => {
    if (searchParams.get('view') === TICKETS_TAB) return TICKETS_TAB;
    const fromUrl = searchParams.get('tab');
    return fromUrl === 'open_manifest' || fromUrl === 'received' || fromUrl === 'dispatched'
      ? fromUrl
      : 'oov';
  });
  const isManifestView = view === 'open_manifest' || view === 'received';
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');
  // Tracking ids confirmed by pressing Enter (typically a barcode scanner) -
  // kept separate from the live input buffer so rapid scans never race each
  // other (see utils/scannerInput.ts). Rendered as chips beside the input.
  const [scannedIds, setScannedIds] = useState<string[]>([]);
  const combinedSearch = useMemo(
    () => [...scannedIds, searchQuery.trim()].filter(Boolean).join(', '),
    [scannedIds, searchQuery],
  );
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const pager = useCursorPagination();
  const [pageSizeChoice, setPageSizeChoice] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectionByTab, setSelectionByTab] = useState<Record<OOVTab, Map<string, Order>>>(createEmptySelections);
  const [isActionOpen, setIsActionOpen] = useState(false);
  const [selectedNextStatus, setSelectedNextStatus] = useState<ParcelStatus | ''>('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  // setStatusUpdating only disables the button on the next render, so two
  // clicks in the same frame both get through and dispatch the batch twice.
  const submitting = useRef(false);
  const [statusUpdateProgress, setStatusUpdateProgress] = useState<{ completed: number; total: number } | null>(null);
  const [actionError, setActionError] = useState('');
  const [remarkPopupOrder, setRemarkPopupOrder] = useState<Order | null>(null);
  const [dispatchMethod, setDispatchMethod] = useState<'manifest' | 'tpl' | 'upaya'>('manifest');
  const [reasonRemarks, setReasonRemarks] = useState('');
  // "Via Manifest" doesn't change status at all - it stages the selection onto
  // whichever manifest heads for this branch (opening one if needed) instead
  // of calling the status API. Parcels stay `oov` until that manifest is
  // dispatched from the Open Manifest tab.
  const [branches, setBranches] = useState<Branch[]>([]);
  const [manifestBranchId, setManifestBranchId] = useState('');
  const [manifestNotice, setManifestNotice] = useState('');
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  const [outsideTab, setOutsideTab] = useState<OutsideTabMatch[]>([]);
  const [outsideTabOpen, setOutsideTabOpen] = useState(false);

  useEffect(() => { listBranches().then(setBranches).catch(() => {}); }, []);

  // Badge counts follow the search, so a scanned parcel shows "1" on its tab
  // instead of the unfiltered total. Guarded so a slow earlier request can't
  // overwrite a newer search's counts.
  const countsSeqRef = useRef(0);
  const loadTabCounts = useCallback(async () => {
    const seq = ++countsSeqRef.current;
    try {
      const counts = await getStatusCounts(
        TAB_STATUSES,
        debouncedSearch ? { search: debouncedSearch } : undefined,
      );
      if (seq === countsSeqRef.current) setTabCounts(counts);
    } catch {
      // non-fatal; tabs just won't show counts
    }
  }, [debouncedSearch]);

  useEffect(() => { void loadTabCounts(); }, [loadTabCounts]);
  useEffect(() => subscribeToOrderStatusChanged(loadTabCounts), [loadTabCounts]);

  // Debounce search input so every keystroke doesn't fire a request.
  useEffect(() => {
    const handle = setTimeout(() => setDebouncedSearch(combinedSearch), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [combinedSearch]);

  useEffect(() => {
    pager.reset();
    setIsActionOpen(false);
    setActionError('');
  }, [activeTab, debouncedSearch, pager.reset]);

  // Keep tab/search bookmarkable - mirror into the URL (replacing history,
  // not pushing, so the back button doesn't step through every keystroke).
  useEffect(() => {
    const next = new URLSearchParams();
    if (activeTab !== 'oov') next.set('tab', activeTab);
    if (debouncedSearch) next.set('search', debouncedSearch);
    if (view === TICKETS_TAB) next.set('view', TICKETS_TAB);
    setSearchParams(next, { replace: true });
  }, [activeTab, debouncedSearch, view, setSearchParams]);

  // Scanning several parcels in a row fires one debounced search per scan -
  // without this, a slower-to-resolve earlier request can land after a later
  // one and stomp its results, making an already-scanned parcel vanish again.
  const loadRequestIdRef = useRef(0);

  const loadOovOrders = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setLoading(true);
    try {
      // A scanner builds up a comma-separated list of tracking ids - fetch
      // enough rows in one page to fit the whole scanned batch, instead of
      // silently cutting it off at the default page size.
      const scannedTermCount = debouncedSearch ? debouncedSearch.split(',').map(t => t.trim()).filter(Boolean).length : 0;
      const pageSize = scannedTermCount > 1 ? Math.min(MAX_ORDER_PAGE_SIZE, Math.max(pageSizeChoice, scannedTermCount)) : pageSizeChoice;

      const res = await getOrders({
        status: TAB_STATUSES[activeTab],
        search: debouncedSearch || undefined,
        pageSize,
        cursor: pager.request.cursor,
        dir: pager.request.dir,
      });
      if (requestId !== loadRequestIdRef.current) return;
      if (res?.success && Array.isArray(res.data)) {
        setOrders(res.data);
        setMeta(res.meta ?? null);
        setLoadError('');

        // Scanned ids that aren't in this tab would otherwise just be absent
        // from the table - look them up across every status to say where they
        // are. Only when the whole result fits on this page, else a match
        // could simply be on a later page.
        const terms = debouncedSearch.split(',').map(t => t.trim()).filter(Boolean);
        const missing = [...new Map(terms.map(t => [t.toLowerCase(), t])).values()]
          .filter(term => !res.data.some(order => matchesSearchTerm(order, term)));
        const allOnPage = res.data.length >= (res.meta?.total ?? res.data.length);
        const singleTermWithHits = terms.length === 1 && res.data.length > 0;
        if (missing.length === 0 || !allOnPage || singleTermWithHits) {
          setOutsideTab([]);
        } else {
          const lookup = await getOrders({
            search: missing.join(', '),
            pageSize: Math.min(MAX_ORDER_PAGE_SIZE, Math.max(missing.length, PAGE_SIZE)),
          }).catch(() => null);
          if (requestId !== loadRequestIdRef.current) return;
          const found = lookup?.success && Array.isArray(lookup.data) ? lookup.data : [];
          setOutsideTab(
            missing
              .map(term => ({ term, order: found.find(order => matchesSearchTerm(order, term)) }))
              // A lone free-text term ("Ram") never exact-matches; only a scan
              // batch is known to be ids, so only there is "not found" meaningful.
              .filter(match => match.order || terms.length > 1),
          );
        }
      }
    } catch {
      if (requestId !== loadRequestIdRef.current) return;
      setLoadError('Failed to load orders. Showing the last loaded data, if any.');
    } finally {
      if (requestId === loadRequestIdRef.current) setLoading(false);
    }
  }, [activeTab, debouncedSearch, pager.request, pageSizeChoice]);

  useEffect(() => {
    loadOovOrders();
  }, [loadOovOrders]);

  useEffect(() => subscribeToOrderStatusChanged(loadOovOrders), [loadOovOrders]);

  const visibleOrders = orders;
  const totalCount = meta?.total ?? visibleOrders.length;
  const totalPages = meta?.totalPages ?? 1;

  const selectionMap = selectionByTab[activeTab];
  const selectedIds = useMemo(() => new Set<string | number>(selectionMap.keys()), [selectionMap]);
  const selectedOrders = useMemo(() => Array.from(selectionMap.values()), [selectionMap]);
  const visibleOrderIds = visibleOrders.map(order => order.id);
  const allVisibleSelected = visibleOrderIds.length > 0 && visibleOrderIds.every(id => selectedIds.has(id));
  const someVisibleSelected = visibleOrderIds.some(id => selectedIds.has(id));

  const allowedStatusOptions = useMemo(() => {
    if (selectedOrders.length === 0) return [];

    const [firstOrder, ...remainingOrders] = selectedOrders;
    const firstAllowed = new Set(STATUS_TRANSITIONS[firstOrder.status]);

    return Array.from(firstAllowed).filter(status =>
      remainingOrders.every(order => STATUS_TRANSITIONS[order.status].includes(status)),
    );
  }, [selectedOrders]);

  const effectiveNextStatus =
    selectedNextStatus && allowedStatusOptions.includes(selectedNextStatus)
      ? selectedNextStatus
      : allowedStatusOptions[0] || '';

  const isDispatchAction = effectiveNextStatus === 'dispatched';
  const isReasonRequiredAction = REASON_REQUIRED_STATUSES.includes(effectiveNextStatus as ParcelStatus);

  // Focus the popover when it opens so Up/Down/Enter drive it straight away,
  // without the user having to Tab into an option first.
  const statusPopoverRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isActionOpen) statusPopoverRef.current?.focus();
  }, [isActionOpen]);

  const toggleRowSelection = (orderId: string | number) => {
    const order = visibleOrders.find(o => o.id === orderId);
    if (!order) return;

    setSelectionByTab(prev => {
      const nextMap = new Map(prev[activeTab]);
      if (nextMap.has(String(orderId))) {
        nextMap.delete(String(orderId));
      } else {
        nextMap.set(String(orderId), order);
      }
      return { ...prev, [activeTab]: nextMap };
    });
  };

  const toggleVisibleSelection = () => {
    setSelectionByTab(prev => {
      const nextMap = new Map(prev[activeTab]);
      if (allVisibleSelected) {
        visibleOrders.forEach(order => nextMap.delete(String(order.id)));
      } else {
        visibleOrders.forEach(order => nextMap.set(String(order.id), order));
      }
      return { ...prev, [activeTab]: nextMap };
    });
  };

  const openStatusAction = () => {
    const nextOpen = !isActionOpen;
    setIsActionOpen(nextOpen);

    if (selectedOrders.length === 0) {
      setActionError('Select at least one order first.');
      return;
    }

    setActionError(allowedStatusOptions.length > 0 ? '' : 'No valid status transition is available for the selected order status.');
    setSelectedNextStatus(effectiveNextStatus);
  };

  const applyStatusChange = async () => {
    setActionError('');

    if (selectedOrders.length === 0) {
      setActionError('Select at least one order first.');
      return;
    }

    if (!effectiveNextStatus || !allowedStatusOptions.includes(effectiveNextStatus)) {
      setActionError('Selected status is not allowed for the current order status.');
      return;
    }

    if (isReasonRequiredAction && !reasonRemarks.trim()) {
      setActionError('A reason remark is required to cancel or fail an order.');
      return;
    }

    if (isDispatchAction && dispatchMethod === 'manifest' && !manifestBranchId) {
      setActionError('Pick the destination branch.');
      return;
    }

    if (submitting.current) return;
    submitting.current = true;

    const ids = selectedOrders.map(order => String(order.id));
    setStatusUpdating(true);
    setStatusUpdateProgress({ completed: 0, total: ids.length });
    try {
      const batches = Array.from(
        { length: Math.ceil(ids.length / STATUS_UPDATE_BATCH_SIZE) },
        (_, index) => ids.slice(index * STATUS_UPDATE_BATCH_SIZE, (index + 1) * STATUS_UPDATE_BATCH_SIZE),
      );
      const failed: Array<{ trackingId: string; error?: string }> = [];
      let completed = 0;

      // Via Manifest never calls the status API - it stages the selection onto
      // whichever manifest heads for the chosen branch. Status only changes
      // once that manifest is dispatched from the Open Manifest tab.
      if (isDispatchAction && dispatchMethod === 'manifest') {
        const res = await addOrdersToBranchManifest(ids, manifestBranchId);
        if (res.data.rejected.length > 0) {
          setActionError(res.data.rejected.map(r => `${r.trackingId}: ${r.reason}`).join(' · '));
          await loadOovOrders();
          return;
        }
        setManifestNotice(res.message);
      } else if (isDispatchAction && dispatchMethod === 'tpl') {
        // Hand off to NCM: creates their orders; parcels stay
        // in Transit until the partner's pickup webhook moves them to In Transit.
        for (const batch of batches) {
          const res = await handoffToNcm(batch);
          failed.push(...(res.data ?? []).filter(item => !item.success));
          completed += batch.length;
          setStatusUpdateProgress({ completed, total: ids.length });
        }
      } else if (isDispatchAction && dispatchMethod === 'upaya') {
        // Hand off to Upaya: creates the Upaya orders (area + service type
        // both auto-derived server-side per parcel) and moves the parcel
        // straight to dispatched (same as NCM/manifest), then Upaya's
        // webhooks/reconciliation carry it the rest of the way.
        for (const batch of batches) {
          const res = await handoffParcelsToUpaya(batch);
          failed.push(...(res.data ?? []).filter(item => !item.success));
          completed += batch.length;
          setStatusUpdateProgress({ completed, total: ids.length });
        }
      } else {
        // The regular bulk-status endpoint also remains bounded. Splitting it
        // makes this path safe for selections across multiple 500-row pages,
        // and produces a clear partial-progress state if a later batch fails.
        for (const batch of batches) {
          await bulkUpdateOrderStatus(batch, effectiveNextStatus, {
            remarks: isReasonRequiredAction ? reasonRemarks.trim() : undefined,
          });
          completed += batch.length;
          setStatusUpdateProgress({ completed, total: ids.length });
        }
      }
      await loadOovOrders();

      if (failed.length > 0) {
        const preview = failed
          .slice(0, 5)
          .map(item => `${item.trackingId}: ${item.error || 'failed'}`)
          .join(' · ');
        const remainder = failed.length > 5 ? ` · +${failed.length - 5} more` : '';
        setActionError(`${ids.length - failed.length} processed; ${failed.length} could not be handed off. ${preview}${remainder}`);
        return;
      }

      setSelectionByTab(prev => ({ ...prev, [activeTab]: new Map() }));
      setIsActionOpen(false);
      setSelectedNextStatus('');
      setDispatchMethod('manifest');
      setManifestBranchId('');
      setReasonRemarks('');
    } catch (err: unknown) {
      // Earlier batches are committed independently. Refresh before showing a
      // later-batch failure so the table never keeps showing stale Transit rows.
      await loadOovOrders();
      const e = err as { code?: string; response?: { data?: { message?: unknown } } } | null;
      const serverMessage = e?.response?.data?.message;
      // A timed-out handoff keeps running on the server, so the parcels may
      // already be with the carrier - say so instead of a bare failure.
      const timedOut = e?.code === 'ECONNABORTED' || e?.code === 'ETIMEDOUT';
      const message = typeof serverMessage === 'string'
        ? serverMessage
        : timedOut && isDispatchAction && dispatchMethod !== 'manifest'
          ? `${dispatchMethod === 'tpl' ? 'NCM' : 'Upaya'} is taking too long to respond. Check the In Transit tab before retrying - the orders may already be handed off.`
          : timedOut
            ? 'The server is taking too long to respond. Refresh and check the orders before retrying.'
            : 'Failed to change order status.';
      setActionError(message);
    } finally {
      submitting.current = false;
      setStatusUpdating(false);
      setStatusUpdateProgress(null);
    }
  };

  const moveSelectedStatus = (direction: 1 | -1) => {
    if (allowedStatusOptions.length === 0) return;

    const currentIndex = allowedStatusOptions.findIndex(status => status === effectiveNextStatus);
    const safeIndex = currentIndex === -1 ? 0 : currentIndex;
    const nextIndex = (safeIndex + direction + allowedStatusOptions.length) % allowedStatusOptions.length;
    setSelectedNextStatus(allowedStatusOptions[nextIndex]);
  };

  const handleStatusPopoverKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // Don't hijack typing/navigation inside the reason field or the rider/branch
    // search fields - those keys belong to the focused field.
    const tag = (event.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (event.key === 'Enter') {
      event.preventDefault();
      void applyStatusChange();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveSelectedStatus(1);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSelectedStatus(-1);
    }
  };

  const buildExportRows = (rows: Order[]) => {
    // Mirrors the table on screen, where the Last Updated cell shows who and
    // when - two things, so two columns here rather than one.
    const headers = ['Order ID', 'Date', 'Tracking ID', 'Order Type', 'Sender', 'Receiver', 'Location', 'Address', 'Carrier', 'Weight', 'COD', 'Last Updated By', 'Last Updated', 'Remarks', ...STATUS_TIMELINE_HEADERS];
    const dataRows = rows.map(order => [
      `#${order.orderNumber}`,
      toBsDateTimeCell(order.createdAtRaw || order.createdAt),
      order.trackingId,
      order.orderType,
      order.senderName,
      order.receiverName,
      order.destination,
      order.receiverAddress || '',
      order.carrierLabel || '',
      order.weightKg ? `${order.weightKg} Kg` : '',
      order.codAmount,
      order.lastUpdatedBy || '',
      toBsDateTimeCell(order.lastUpdatedAt) || '',
      order.remarks || '',
      ...statusTimelineCells(order.statusTimestamps),
    ]);
    return { headers, rows: dataRows };
  };

  const downloadCsv = async () => {
    let rows: Order[] = visibleOrders;

    try {
      const res = await getOrders({ status: TAB_STATUSES[activeTab], search: debouncedSearch || undefined, withArrival: true });
      if (res?.success && Array.isArray(res.data)) {
        rows = res.data;
      }
    } catch {
      // fall back to the currently loaded page
    }

    const { headers, rows: exportRows } = buildExportRows(rows);
    await downloadExcel('oov-orders.xlsx', 'OOV Orders', headers, exportRows);
  };

  const handlePrintLabels = () => {
    const labelOrders = selectedOrders.length > 0 ? selectedOrders : visibleOrders;
    void printLabels(labelOrders);
  };

  const oovColumns = [
    {
      header: 'ORDER ID',
      accessor: (order: Order) => `#${order.orderNumber}`,
      className: 'oov-sn-cell',
    },
    { header: 'DATE', accessor: (order: Order) => toBsDate(order.createdAt) || '-' },
    {
      header: 'TRACKING ID',
      accessor: (order: Order) => (
        <Link to={`/orders/track/${order.trackingId}`} className="tracking-id-link">{order.trackingId}</Link>
      ),
      className: 'oov-tracking-cell',
    },
    {
      header: 'ORDER TYPE',
      accessor: (order: Order) => <span className="oov-order-type">{order.orderType}</span>,
    },
    {
      header: 'SENDER',
      accessor: (order: Order) => (
        <div className="oov-party-cell">
          <span>{order.senderName}</span>
          <small>{order.senderPhone}</small>
        </div>
      ),
    },
    {
      header: 'RECEIVER',
      accessor: (order: Order) => (
        <div className="oov-party-cell">
          <span>{order.receiverName}</span>
          <small><ReceiverPhones phone={order.receiverPhone} alternate={order.receiverAlternatePhone} /></small>
        </div>
      ),
    },
    {
      header: 'LOCATION',
      // Destination hub plus the receiver's street address - riders and hub
      // staff need both to route a parcel, not just the hub name.
      accessor: (order: Order) => (
        <div className="oov-location-cell">
          <span>{order.destination || '-'}</span>
          {order.receiverAddress && <small title={order.receiverAddress}>{order.receiverAddress}</small>}
        </div>
      ),
    },
    {
      header: 'CARRIER',
      accessor: (order: Order) =>
        order.carrierLabel ? <StatusChip tone="info">{order.carrierLabel}</StatusChip> : '-',
    },
    { header: 'WEIGHT', accessor: (order: Order) => (order.weightKg ? `${order.weightKg} Kg` : '-') },
    { header: 'COD', accessor: (order: Order) => formatMoney(order.codAmount) },
    {
      header: 'LAST UPDATED',
      accessor: (order: Order) => (
        <div className="oov-updated-cell">
          <span>{order.lastUpdatedBy || '-'}</span>
          <span>{toBsDateTimeCell(order.lastUpdatedAt) || '-'}</span>
        </div>
      ),
    },
    { header: 'REMARKS', accessor: (order: Order) => (
      <button
        type="button"
        className="oov-remarks-cell-btn"
        onClick={() => setRemarkPopupOrder(order)}
        title={order.remarks || 'Add remark'}
      >
        {order.remarks || '-'}
      </button>
    ), className: 'oov-remarks-cell' },
  ];

  return (
    <div className="oov-operations-container">
      <Toast tone="error" message={actionError} onShown={() => setActionError('')} />
      <PageHeader title="Transit Operations">
        <StageTicketsButton
          category="delivery"
          active={view === TICKETS_TAB}
          onClick={() => setView(view === TICKETS_TAB ? activeTab : TICKETS_TAB)}
        />
      </PageHeader>

      {/* No tab is selected while the tickets list is showing. */}
      <SegmentedTabs
        ariaLabel="Order operation filters"
        value={view}
        onChange={(v) => {
          setView(v);
          if (v === 'oov' || v === 'dispatched') setActiveTab(v);
        }}
        options={[
          { value: 'oov', label: TAB_LABELS.oov, count: tabCounts['oov'] },
          { value: 'open_manifest', label: 'Open Manifest' },
          { value: 'dispatched', label: TAB_LABELS.dispatched, count: tabCounts['dispatched'] },
          { value: 'received', label: 'Receive Manifest' },
        ]}
      />

      {view === TICKETS_TAB ? (
        <StageTicketsPanel category="delivery" />
      ) : isManifestView ? (
        <TransitManifestPanel statusFilter={view === 'received' ? 'received' : 'active'} />
      ) : (
      <>
      {loadError && <p className="oov-action-error">{loadError}</p>}
      {manifestNotice && <p className="oov-action-notice">{manifestNotice}</p>}

      <div className="oov-toolbar">
        <div />
        <div className="oov-toolbar-actions">
          {selectedIds.size > 0 && (
            <span className="oov-selected-count">
              {selectedIds.size} order{selectedIds.size === 1 ? '' : 's'} selected
            </span>
          )}
          <div className="oov-action-anchor">
            <Button variant="secondary" className="oov-outline-btn" onClick={openStatusAction} disabled={statusUpdating}>
              Action{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
            </Button>
            {isActionOpen && (
              <div
                ref={statusPopoverRef}
                className="oov-status-popover"
                tabIndex={-1}
                role="listbox"
                aria-label="Next status"
                onKeyDown={handleStatusPopoverKeyDown}
              >
                <div className="oov-status-popover-header">
                  <span>Next status</span>
                  <button type="button" onClick={() => setIsActionOpen(false)} aria-label="Close status action">
                    &times;
                  </button>
                </div>
                <div className="oov-status-options">
                  {allowedStatusOptions.length === 0 ? (
                    <p className="oov-status-empty">No valid transitions</p>
                  ) : allowedStatusOptions.map(status => (
                    <button
                      key={status}
                      type="button"
                      className={`oov-status-option ${effectiveNextStatus === status ? 'selected' : ''}`}
                      onClick={() => setSelectedNextStatus(status)}
                      disabled={statusUpdating}
                    >
                      {STATUS_LABELS[status]}
                    </button>
                  ))}
                </div>
                {isDispatchAction && (
                  <div className="oov-dispatch-method">
                    <label className="oov-dispatch-radio">
                      <input
                        type="radio"
                        name="dispatchMethod"
                        value="manifest"
                        checked={dispatchMethod === 'manifest'}
                        onChange={() => setDispatchMethod('manifest')}
                        disabled={statusUpdating}
                      />
                      <span>Via Manifest</span>
                    </label>
                    <label className="oov-dispatch-radio">
                      <input
                        type="radio"
                        name="dispatchMethod"
                        value="tpl"
                        checked={dispatchMethod === 'tpl'}
                        onChange={() => setDispatchMethod('tpl')}
                        disabled={statusUpdating}
                      />
                      <span>Via 3PL (NCM)</span>
                    </label>
                    <label className="oov-dispatch-radio">
                      <input
                        type="radio"
                        name="dispatchMethod"
                        value="upaya"
                        checked={dispatchMethod === 'upaya'}
                        onChange={() => setDispatchMethod('upaya')}
                        disabled={statusUpdating}
                      />
                      <span>Via 3PL (Upaya)</span>
                    </label>
                  </div>
                )}
                {isDispatchAction && dispatchMethod === 'manifest' && (
                  <div className="oov-manifest-fields">
                    <label className="oov-reason-label">Destination Branch</label>
                    <SearchableSelect
                      options={branches.map(b => ({ id: b.id, label: b.name, description: b.district ?? undefined }))}
                      value={manifestBranchId}
                      onChange={setManifestBranchId}
                      placeholder="Where are these leaving for?"
                      searchPlaceholder="Search branches…"
                      disabled={statusUpdating}
                    />
                    <p className="oov-status-empty">
                      Orders not covered by this branch are skipped. The rest are staged onto that
                      branch's manifest (a free open one, or a new one) and stay in Transit -
                      nothing dispatches until that manifest is sent from the Open Manifest tab.
                    </p>
                  </div>
                )}
                {isDispatchAction && dispatchMethod === 'tpl' && (
                  <div className="oov-manifest-fields">
                    <p className="oov-status-empty">
                      NCM's destination branch is matched automatically from each order's destination
                      hub. Orders whose destination has no matching branch are skipped, and orders stay in Transit
                      until NCM confirms pickup, then follow their tracking automatically.
                    </p>
                  </div>
                )}
                {isDispatchAction && dispatchMethod === 'upaya' && (
                  <div className="oov-manifest-fields">
                    <p className="oov-status-empty">
                      Upaya delivery area and service type are both matched automatically from each order's
                      destination hub. Orders whose destination has no confident match are skipped, and orders move
                      straight to dispatched, then follow Upaya's tracking automatically.
                    </p>
                  </div>
                )}
                {isReasonRequiredAction && (
                  <div className="oov-reason-field">
                    <label className="oov-reason-label">
                      Reason
                    </label>
                    <textarea
                      rows={2}
                      value={reasonRemarks}
                      onChange={e => setReasonRemarks(e.target.value)}
                      placeholder={`Reason to ${STATUS_LABELS[effectiveNextStatus as ParcelStatus]?.toLowerCase() || 'cancel/fail'}...`}
                      className="oov-reason-textarea"
                      disabled={statusUpdating}
                    />
                  </div>
                )}
                {statusUpdateProgress && (
                  <p className="oov-status-empty" aria-live="polite">
                    Processing {statusUpdateProgress.completed} of {statusUpdateProgress.total} orders…
                  </p>
                )}
                <div className="oov-status-submit-row">
                  <Button variant="secondary" className="oov-outline-btn" onClick={() => { setIsActionOpen(false); setReasonRemarks(''); }}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    className="oov-apply-btn"
                    onClick={applyStatusChange}
                    disabled={
                      statusUpdating ||
                      !effectiveNextStatus ||
                      (isReasonRequiredAction && !reasonRemarks.trim()) ||
                      (isDispatchAction && dispatchMethod === 'manifest' && !manifestBranchId)
                    }
                  >
                    {statusUpdating
                      ? `Processing ${statusUpdateProgress?.completed ?? 0}/${statusUpdateProgress?.total ?? selectedOrders.length}...`
                      : isDispatchAction && dispatchMethod === 'manifest'
                        ? 'Add to manifest'
                        : 'Submit'}
                  </Button>
                </div>
              </div>
            )}
          </div>
          <Button variant="secondary" className="oov-outline-btn" onClick={downloadCsv}>
            <Download size={14} /> Download
          </Button>
          <Button variant="secondary" className="oov-outline-btn" onClick={handlePrintLabels} disabled={visibleOrders.length === 0}>
            <Printer size={14} /> {selectedOrders.length > 0 ? `Print ${selectedOrders.length} Selected` : `Print All (${visibleOrders.length})`}
          </Button>
        </div>
      </div>

      <div className="oov-search-wrap">
        <label className="oov-search">
          <Search size={16} />
          <input
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            onKeyDown={event => commitScannedTerm(event, setScannedIds, setSearchQuery)}
            onPaste={event => handleScannerPaste(event, setScannedIds, setSearchQuery)}
            placeholder="Search tracking id or #2980"
          />
          {(searchQuery || scannedIds.length > 0) && (
            <button type="button" onClick={() => { setSearchQuery(''); setScannedIds([]); }} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </label>
        {scannedIds.length > 0 && (
          <div className="scan-chip-list">
            {scannedIds.map(id => (
              <span key={id} className="scan-chip">
                {id}
                <button
                  type="button"
                  onClick={() => setScannedIds(prev => prev.filter(x => x !== id))}
                  aria-label={`Remove ${id}`}
                >
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
        )}
        {outsideTab.length > 0 && (
          <div className="oov-outside-tab" role="status">
            <button
              type="button"
              className="oov-outside-tab-title"
              aria-expanded={outsideTabOpen}
              onClick={() => setOutsideTabOpen(open => !open)}
            >
              {outsideTab.length} not in {TAB_LABELS[activeTab]}
              <ChevronDown size={16} className={`oov-outside-tab-chevron${outsideTabOpen ? ' is-open' : ''}`} />
            </button>
            {outsideTabOpen && (
            <ul className="oov-outside-tab-list">
              {outsideTab.map(({ term, order }) => {
                const otherTab = order ? tabForStatus(order.status) : undefined;
                return (
                  <li key={term}>
                    <span className="oov-outside-tab-id">{order?.trackingId ?? term}</span>
                    {!order ? (
                      <StatusChip tone="danger">Not found</StatusChip>
                    ) : otherTab && otherTab !== activeTab ? (
                      <button
                        type="button"
                        className="oov-outside-tab-switch"
                        onClick={() => { setView(otherTab); setActiveTab(otherTab); }}
                        title={`Open ${TAB_LABELS[otherTab]} tab`}
                      >
                        <StatusChip tone={getOrderStatusTone(order.status)}>{STATUS_LABELS[order.status]}</StatusChip>
                      </button>
                    ) : (
                      <StatusChip tone={getOrderStatusTone(order.status)}>{STATUS_LABELS[order.status]}</StatusChip>
                    )}
                  </li>
                );
              })}
            </ul>
            )}
          </div>
        )}
      </div>

      <Table
        columns={oovColumns}
        data={visibleOrders}
        selectedIds={selectedIds}
        onToggleRow={toggleRowSelection}
        allSelected={allVisibleSelected}
        someSelected={someVisibleSelected}
        onToggleAll={toggleVisibleSelection}
        // Only blank the table for the very first load - re-searching (e.g.
        // one debounced request per scanned parcel) would otherwise flash the
        // whole table to "Loading..." and back on every single scan.
        loading={loading && orders.length === 0}
        loadingMessage="Loading orders..."
        emptyMessage="No orders found."
        tableClassName="oov-table"
      />

      <Pagination
        ariaLabel="OOV pagination"
        page={pager.page}
        totalPages={totalPages}
        cursor={pager.controls(meta)}
        pageSize={pageSizeChoice}
        pageSizeLabel="transit orders"
        onPageSizeChange={(size) => {
          setPageSizeChoice(size);
          pager.reset();
        }}
        summary={`${totalCount} order${totalCount === 1 ? '' : 's'}`}
      />

      {remarkPopupOrder && (
        <QuickRemarkPopup
          orderId={remarkPopupOrder.id}
          trackingId={remarkPopupOrder.trackingId}
          onClose={() => setRemarkPopupOrder(null)}
        />
      )}
      </>
      )}
    </div>
  );
};

export default OOVOperations;
