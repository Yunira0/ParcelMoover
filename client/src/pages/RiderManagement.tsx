import React, { useState, useEffect, useCallback } from 'react';
import Banner from '../components/Banner';
import { apiErrorMessage } from '../utils/serverValidation';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, FolderOpen, Download } from 'lucide-react';
import Table, { TableRowActions } from '../components/Table';
import { toBsDate } from '../utils/nepaliDate';
import UserActionModal from '../components/UserActionModal';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import SegmentedTabs from '../components/SegmentedTabs';
import StatusChip from '../components/StatusChip';
import ToggleSwitch from '../components/ToggleSwitch';
import Button from '../components/Button';
import UserDocumentsModal from '../components/UserDocumentsModal';
import { getRiders, getAllRiders, updateUserStatus } from '../services/users.service';
import { downloadExcel } from '../utils/excel';
import './RiderManagement.css';
import { Toast } from '../components/toast';

interface RiderUser {
  id: string;
  sn: number;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  orders: {
    total: number;
    delivered: number;
    returned: number;
  };
  payment: string;
  status: 'active' | 'inactive';
  joined: string;
  // Non-null only for placeholder rows standing in for a 3PL (NCM/Upaya)
  // rather than a real employee — see riders.carrier_code.
  carrierCode: string | null;
}

// Starting rows-per-page. The selector below the table can change it; the
// server caps any value at 100 (auth.controller LIST_MAX_PAGE_SIZE).
const PAGE_SIZE = 20;

const RiderManagement: React.FC = () => {
  const navigate = useNavigate();
  const [riders, setRiders] = useState<RiderUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMode, setActionMode] = useState<'edit' | 'password'>('edit');
  const [activeRider, setActiveRider] = useState<RiderUser | null>(null);
  const [documentsRider, setDocumentsRider] = useState<RiderUser | null>(null);
  const [statusSavingIds, setStatusSavingIds] = useState<Set<string>>(new Set());
  const [statusError, setStatusError] = useState('');
  // A failed load must not look like an empty list.
  const [loadError, setLoadError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSizeChoice, setPageSizeChoice] = useState(PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [exporting, setExporting] = useState(false);

  const loadRiders = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const params: Record<string, string | number> = { page, pageSize: pageSizeChoice };
      if (searchQuery) params.search = searchQuery;
      if (filter !== 'all') params.status = filter;

      const res = await getRiders(params);
      if (res && res.success && Array.isArray(res.data)) {
        setRiders(res.data);
        if (res.meta) {
          setTotalPages(res.meta.totalPages);
          setTotal(res.meta.total);
        }
      } else {
        setRiders([]);
      }
    } catch (err) {
      console.error('Failed to load riders:', err);
      setLoadError(apiErrorMessage(err, 'Could not load riders'));
    } finally {
      setLoading(false);
    }
  }, [page, pageSizeChoice, searchQuery, filter]);

  useEffect(() => {
    loadRiders();
  }, [loadRiders]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, filter]);

  // Exports every rider matching the current filters, not just the visible
  // page, with the table's columns minus Documents and Action (those are
  // buttons, not data). Parcels are split into numeric columns so Excel can
  // sum and sort them.
  const handleExport = async () => {
    setExporting(true);
    try {
      const params: { search?: string; status?: string } = {};
      if (searchQuery) params.search = searchQuery;
      if (filter !== 'all') params.status = filter;
      const res = await getAllRiders(params);
      if (!res?.success || !Array.isArray(res.data)) {
        setStatusError('Could not load riders for the download. Please try again.');
        return;
      }
      const headers = [
        'SN', 'Employee ID', 'Name', 'Carrier', 'Email', 'Phone', 'Location',
        'Total Orders', 'Delivered', 'Returned', 'Payment', 'Status', 'Joined (BS)',
      ];
      const rows = (res.data as RiderUser[]).map((r, index) => [
        index + 1,
        r.carrierCode ? '' : r.employeeId || '',
        r.name,
        r.carrierCode === 'ncm' ? 'NCM' : r.carrierCode === 'upaya' ? 'Upaya' : r.carrierCode || '',
        r.email,
        r.phone,
        r.location,
        r.orders?.total ?? 0,
        r.orders?.delivered ?? 0,
        r.orders?.returned ?? 0,
        r.payment,
        r.status === 'active' ? 'Active' : 'Inactive',
        toBsDate(r.joined) || '',
      ]);
      await downloadExcel(filter === 'active' ? 'riders-active.xlsx' : 'riders.xlsx', 'Riders', headers, rows);
    } catch (err) {
      console.error('Failed to export riders:', err);
      setStatusError('Could not download riders. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const toggleRiderStatus = async (rider: RiderUser) => {
    const nextStatus = rider.status === 'active' ? 'inactive' : 'active';
    setStatusError('');
    setStatusSavingIds(prev => new Set(prev).add(rider.id));
    setRiders(prev => prev.map(r => (r.id === rider.id ? { ...r, status: nextStatus } : r)));
    try {
      await updateUserStatus('rider', rider.id, nextStatus);
    } catch (err) {
      console.error('Failed to update rider status:', err);
      setRiders(prev => prev.map(r => (r.id === rider.id ? { ...r, status: rider.status } : r)));
      setStatusError(`Failed to set ${rider.name} ${nextStatus}. Please try again.`);
    } finally {
      setStatusSavingIds(prev => {
        const next = new Set(prev);
        next.delete(rider.id);
        return next;
      });
    }
  };

  const columns = [
    { header: 'SN', accessor: 'sn' as keyof RiderUser },
    // A carrier placeholder (NCM/Upaya) isn't a real employee, so it never
    // shows one even though the row itself still gets a DB-assigned number.
    { header: 'EMPLOYEE ID', accessor: (r: RiderUser) => (r.carrierCode ? '—' : r.employeeId || '—') },
    {
      header: 'NAME',
      accessor: (item: RiderUser) => (
        <div className="rider-name-cell">
          {item.name}
          {item.carrierCode && (
            <StatusChip variant="outline" tone="neutral">
              {item.carrierCode === 'ncm' ? 'NCM' : item.carrierCode === 'upaya' ? 'Upaya' : item.carrierCode}
            </StatusChip>
          )}
        </div>
      ),
    },
    { header: 'EMAIL', accessor: 'email' as keyof RiderUser },
    { header: 'PHONE', accessor: 'phone' as keyof RiderUser },
    { header: 'LOCATION', accessor: 'location' as keyof RiderUser },
    {
      header: 'PARCELS',
      accessor: (item: RiderUser) => (
        <div className="rider-orders-info">
          <span>TOTAL ORDERS: {item.orders.total}</span>
          Delivered: {item.orders.delivered}<br />
          Returned: {item.orders.returned}
        </div>
      ) },
    { header: 'PAYMENT', accessor: 'payment' as keyof RiderUser },
    {
      header: 'STATUS',
      accessor: (item: RiderUser) => (
        <div className="rider-status-cell">
          <ToggleSwitch
            checked={item.status === 'active'}
            disabled={statusSavingIds.has(item.id)}
            onChange={() => toggleRiderStatus(item)}
            ariaLabel={`Set ${item.name} ${item.status === 'active' ? 'inactive' : 'active'}`}
          />
          <StatusChip variant="solid" tone={item.status === 'active' ? 'success' : 'danger'}>
            {item.status}
          </StatusChip>
        </div>
      ) },
    { header: 'JOINED', accessor: (r: RiderUser) => toBsDate(r.joined) || '—' },
    // Registration documents, in the same slot vendor management puts them:
    // last read-only column before the row actions.
    {
      header: 'DOCUMENTS',
      accessor: (item: RiderUser) => (
        <Button variant="outline" size="sm" onClick={() => setDocumentsRider(item)}>
          <FolderOpen size={14} />
          View
        </Button>
      ),
    },
    {
      header: 'ACTION',
      accessor: (item: RiderUser) => (
        <TableRowActions
          onEdit={() => navigate(`/riders/${item.id}/edit`)}
          onUpdatePassword={() => {
            setActiveRider(item);
            setActionMode('password');
          }}
        />
      ) }
  ];

  return (
    <div className="rider-management-container">
      <PageHeader
        title="Rider Management"
        actionLabel="Add new"
        actionIcon={<Plus size={16} />}
        onAction={() => navigate('/riders/new')}
      >
        <Button variant="secondary" onClick={handleExport} disabled={loading || exporting || total === 0}>
          <Download size={16} /> {exporting ? 'Preparing…' : 'Download Excel'}
        </Button>
      </PageHeader>

      <div className="rider-filters">
        <SegmentedTabs
          ariaLabel="Rider status filter"
          fullWidth={false}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'ACTIVE' },
          ]}
        />

        <div className="search-box">
          <Search size={16} style={{ color: 'var(--color-text-caption)' }} />
          <input 
            type="text" 
            placeholder="Search name, phone, email" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <Toast tone="error" message={statusError} onShown={() => setStatusError('')} />
      {loadError && (
        <Banner tone="danger">
          {loadError}{' '}
          <Button variant="outline" size="sm" onClick={() => void loadRiders()}>Retry</Button>
        </Banner>
      )}

      <Table columns={columns} data={riders} selectable={false} loading={loading} />
      {(!loading || total > 0) && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          ariaLabel="Rider management pagination"
          summary={`${total} rider${total !== 1 ? 's' : ''} total`}
          pageSize={pageSizeChoice}
          pageSizeLabel="riders"
          onPageSizeChange={(size) => {
            setPageSizeChoice(size);
            setPage(1);
          }}
        />
      )}

      <UserDocumentsModal
        isOpen={Boolean(documentsRider)}
        userType="rider"
        target={documentsRider ? { id: documentsRider.id, name: documentsRider.name } : null}
        onClose={() => setDocumentsRider(null)}
      />

      <UserActionModal
        isOpen={Boolean(activeRider)}
        mode={actionMode}
        userType="rider"
        target={activeRider}
        onClose={() => setActiveRider(null)}
        onSuccess={loadRiders}
      />
    </div>
  );
};

export default RiderManagement;
