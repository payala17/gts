import React, { useEffect, useMemo, useState } from 'react';
import {
  Table,
  Button,
  Space,
  Typography,
  Card,
  Tag,
  Input,
  Select,
  message,
} from 'antd';
import { ReloadOutlined, FilterOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CntRequest } from '../../domain/types';
import { cntRequestApi } from '../../infrastructure/api/terminologyApi';

const { Title, Text } = Typography;
const { Search } = Input;

const priorityColors: Record<string, string> = {
  alta: 'red',
  media: 'orange',
  baja: 'green',
};

const changeTypeColors: Record<string, string> = {
  concepto: 'geekblue',
  'sinónimo': 'purple',
  'a definir': 'default',
};

const statusColors: Record<string, string> = {
  enviada: 'blue',
  pendiente: 'orange',
  aprobada: 'green',
  rechazada: 'red',
};

const normalizeValue = (value: string) => value.trim().toLowerCase();

const getTagColor = (value: string, mapping: Record<string, string>, fallback = 'default') => {
  return mapping[normalizeValue(value)] || fallback;
};

const SolicitudesCNTPage: React.FC = () => {
  const [requests, setRequests] = useState<CntRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [originFilter, setOriginFilter] = useState<string | undefined>(undefined);
  const [priorityFilter, setPriorityFilter] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const response = await cntRequestApi.list(true);
      setRequests(response.data);
    } catch {
      message.error('Error al cargar solicitudes CNT');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const originOptions = useMemo(() => {
    return Array.from(new Set(requests.map((item) => item.origin))).filter(Boolean);
  }, [requests]);

  const priorityOptions = useMemo(() => {
    return Array.from(new Set(requests.map((item) => item.priority))).filter(Boolean);
  }, [requests]);

  const statusOptions = useMemo(() => {
    return Array.from(new Set(requests.map((item) => item.status))).filter(Boolean);
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const search = normalizeValue(searchValue);
    return requests.filter((item) => {
      if (originFilter && item.origin !== originFilter) return false;
      if (priorityFilter && item.priority !== priorityFilter) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (!search) return true;
      return (
        normalizeValue(item.proposed_term).includes(search) ||
        normalizeValue(item.requester).includes(search) ||
        String(item.id).includes(search)
      );
    });
  }, [originFilter, priorityFilter, requests, searchValue, statusFilter]);

  const stats = useMemo(() => {
    const total = requests.length;
    const filtered = filteredRequests.length;
    const high = requests.filter((item) => normalizeValue(item.priority) === 'alta').length;
    const pending = requests.filter((item) => normalizeValue(item.status) !== 'enviada').length;
    return { total, filtered, high, pending };
  }, [filteredRequests.length, requests]);

  const handleResetFilters = () => {
    setSearchValue('');
    setOriginFilter(undefined);
    setPriorityFilter(undefined);
    setStatusFilter(undefined);
  };

  const columns = [
    {
      title: 'Id solicitud',
      dataIndex: 'id',
      key: 'id',
      width: 110,
      sorter: (a: CntRequest, b: CntRequest) => a.id - b.id,
      render: (value: number) => <Text code>{value}</Text>,
    },
    {
      title: 'Origen',
      dataIndex: 'origin',
      key: 'origin',
      width: 120,
      render: (value: string) => <Tag color="blue">{value}</Tag>,
    },
    {
      title: 'Recurrencia',
      dataIndex: 'recurrence',
      key: 'recurrence',
      width: 110,
      sorter: (a: CntRequest, b: CntRequest) => a.recurrence - b.recurrence,
      render: (value: number) => <Text>{value}</Text>,
    },
    {
      title: 'Solicitante',
      dataIndex: 'requester',
      key: 'requester',
      width: 220,
      ellipsis: true,
    },
    {
      title: 'Término propuesto',
      dataIndex: 'proposed_term',
      key: 'proposed_term',
      width: 320,
      ellipsis: true,
    },
    {
      title: 'Tipo de cambio',
      dataIndex: 'change_type',
      key: 'change_type',
      width: 140,
      render: (value: string) => (
        <Tag color={getTagColor(value, changeTypeColors)}>{value}</Tag>
      ),
    },
    {
      title: 'Prioridad',
      dataIndex: 'priority',
      key: 'priority',
      width: 120,
      render: (value: string) => (
        <Tag color={getTagColor(value, priorityColors)}>{value}</Tag>
      ),
    },
    {
      title: 'Fecha envio CNT',
      dataIndex: 'sent_date',
      key: 'sent_date',
      width: 150,
      sorter: (a: CntRequest, b: CntRequest) =>
        dayjs(a.sent_date).valueOf() - dayjs(b.sent_date).valueOf(),
      render: (value: string) => dayjs(value).format('DD/MM/YYYY'),
    },
    {
      title: 'Edición objetivo',
      dataIndex: 'target_edition',
      key: 'target_edition',
      width: 140,
    },
    {
      title: 'Estado',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (value: string) => (
        <Tag color={getTagColor(value, statusColors)}>{value}</Tag>
      ),
    },
  ];

  return (
    <div style={{ padding: 24, height: '100vh', overflow: 'auto', background: '#f5f5f5' }}>
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <Title level={3} style={{ margin: 0 }}>Solicitudes CNT</Title>
            <Text type="secondary">Seguimiento de solicitudes terminológicas pendientes</Text>
          </div>
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchRequests}>
              Actualizar
            </Button>
          </Space>
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <Search
              placeholder="Buscar término, solicitante o ID"
              allowClear
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              style={{ width: 260 }}
            />
            <Select
              placeholder="Origen"
              allowClear
              value={originFilter}
              onChange={(value) => setOriginFilter(value)}
              style={{ width: 160 }}
            >
              {originOptions.map((origin) => (
                <Select.Option key={origin} value={origin}>
                  {origin}
                </Select.Option>
              ))}
            </Select>
            <Select
              placeholder="Prioridad"
              allowClear
              value={priorityFilter}
              onChange={(value) => setPriorityFilter(value)}
              style={{ width: 160 }}
            >
              {priorityOptions.map((priority) => (
                <Select.Option key={priority} value={priority}>
                  {priority}
                </Select.Option>
              ))}
            </Select>
            <Select
              placeholder="Estado"
              allowClear
              value={statusFilter}
              onChange={(value) => setStatusFilter(value)}
              style={{ width: 160 }}
            >
              {statusOptions.map((status) => (
                <Select.Option key={status} value={status}>
                  {status}
                </Select.Option>
              ))}
            </Select>
            <Button icon={<FilterOutlined />} onClick={handleResetFilters}>
              Limpiar filtros
            </Button>
          </Space>
          <Space wrap>
            <Tag color="blue">Total: {stats.total}</Tag>
            <Tag color="purple">Mostrando: {stats.filtered}</Tag>
            <Tag color="red">Alta prioridad: {stats.high}</Tag>
            <Tag color={stats.pending > 0 ? 'orange' : 'green'}>
              Pendientes: {stats.pending}
            </Tag>
          </Space>
        </Space>
      </Card>

      <Card>
        <Table
          dataSource={filteredRequests}
          columns={columns}
          rowKey="id"
          loading={loading}
          size="small"
          pagination={{
            defaultPageSize: 12,
            showSizeChanger: true,
            pageSizeOptions: [12, 24, 50, 100],
            showTotal: (total, range) => `${range[0]}-${range[1]} de ${total}`,
          }}
          scroll={{ x: 1400 }}
        />
      </Card>
    </div>
  );
};

export default SolicitudesCNTPage;
