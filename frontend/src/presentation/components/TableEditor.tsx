import React, { useState } from 'react';
import { Table, Button, Input, Space, Popconfirm, message, Tag } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import type { TableRow } from '../pages/TablasMaestrasPage';

interface TableEditorProps {
  data: TableRow[];
  onChange: (data: TableRow[]) => void;
  idLabel: string;
  descLabel: string;
}

export const TableEditor: React.FC<TableEditorProps> = ({
  data,
  onChange,
  idLabel,
  descLabel,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState({ id: '', description: '' });
  const [isAdding, setIsAdding] = useState(false);
  const [newRow, setNewRow] = useState({ id: '', description: '' });

  const handleEdit = (row: TableRow) => {
    setEditingId(row.id);
    setEditingValue({ id: row.id, description: row.description });
  };

  const handleSaveEdit = () => {
    const updatedData = data.map(row =>
      row.id === editingId ? editingValue : row
    );
    onChange(updatedData);
    setEditingId(null);
    message.success('Registro actualizado');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingValue({ id: '', description: '' });
  };

  const handleDelete = (id: string) => {
    const updatedData = data.filter(row => row.id !== id);
    onChange(updatedData);
    message.success('Registro eliminado');
  };

  const handleAdd = () => {
    if (!newRow.id || !newRow.description) {
      message.warning('Complete todos los campos');
      return;
    }
    
    if (data.some(row => row.id === newRow.id)) {
      message.error('Ya existe un registro con este ID');
      return;
    }

    onChange([...data, newRow]);
    setNewRow({ id: '', description: '' });
    setIsAdding(false);
    message.success('Registro agregado');
  };

  const handleCancelAdd = () => {
    setNewRow({ id: '', description: '' });
    setIsAdding(false);
  };

  const columns = [
    {
      title: idLabel,
      dataIndex: 'id',
      key: 'id',
      width: 150,
      render: (text: string, record: TableRow) => {
        if (editingId === record.id) {
          return (
            <Input
              value={editingValue.id}
              onChange={(e) => setEditingValue({ ...editingValue, id: e.target.value })}
              size="small"
            />
          );
        }
        return <Tag style={{ fontFamily: 'monospace' }}>{text}</Tag>;
      },
    },
    {
      title: descLabel,
      dataIndex: 'description',
      key: 'description',
      render: (text: string, record: TableRow) => {
        if (editingId === record.id) {
          return (
            <Input
              value={editingValue.description}
              onChange={(e) => setEditingValue({ ...editingValue, description: e.target.value })}
              size="small"
            />
          );
        }
        return text;
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 120,
      render: (_: unknown, record: TableRow) => {
        if (editingId === record.id) {
          return (
            <Space>
              <Button
                type="text"
                icon={<CheckOutlined />}
                onClick={handleSaveEdit}
                style={{ color: '#52c41a' }}
              />
              <Button
                type="text"
                icon={<CloseOutlined />}
                onClick={handleCancelEdit}
              />
            </Space>
          );
        }
        return (
          <Space>
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleEdit(record)}
              style={{ color: '#1890ff' }}
            />
            <Popconfirm
              title="¿Está seguro de eliminar este registro?"
              onConfirm={() => handleDelete(record.id)}
              okText="Sí"
              cancelText="No"
            >
              <Button
                type="text"
                icon={<DeleteOutlined />}
                danger
              />
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: '16px' }}>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setIsAdding(true)}
          disabled={isAdding}
        >
          Agregar registro
        </Button>
      </div>

      {isAdding && (
        <div style={{ 
          marginBottom: '16px', 
          padding: '16px', 
          background: '#e6f7ff', 
          borderRadius: '8px',
          border: '1px solid #91d5ff',
        }}>
          <Space style={{ width: '100%' }}>
            <Input
              placeholder="ID"
              value={newRow.id}
              onChange={(e) => setNewRow({ ...newRow, id: e.target.value })}
              style={{ width: 150 }}
            />
            <Input
              placeholder="Descripción"
              value={newRow.description}
              onChange={(e) => setNewRow({ ...newRow, description: e.target.value })}
              style={{ width: 300 }}
            />
            <Button type="primary" icon={<CheckOutlined />} onClick={handleAdd}>
              Guardar
            </Button>
            <Button icon={<CloseOutlined />} onClick={handleCancelAdd}>
              Cancelar
            </Button>
          </Space>
        </div>
      )}

      <Table
        dataSource={data}
        columns={columns}
        rowKey="id"
        size="middle"
        pagination={{ pageSize: 15, showSizeChanger: true }}
        style={{ flex: 1 }}
      />
    </div>
  );
};
