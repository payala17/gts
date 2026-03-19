import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Layout, Menu } from 'antd';
import { FileTextOutlined, DatabaseOutlined, NodeIndexOutlined, SwapOutlined, ApartmentOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';

const { Sider } = Layout;

type MenuItem = Required<MenuProps>['items'][number];

const menuItems: MenuItem[] = [
  {
    key: 'terminology',
    icon: <FileTextOutlined />,
    label: 'Terminología',
    children: [
      {
        key: '/codesystem',
        icon: <ApartmentOutlined />,
        label: 'CodeSystem (SCT)',
      },
      {
        key: '/valueset',
        icon: <NodeIndexOutlined />,
        label: 'ValueSet',
      },
      {
        key: '/conceptmap',
        icon: <SwapOutlined />,
        label: 'ConceptMap',
      },
      {
        key: '/solicitudes-cnt',
        icon: <FileTextOutlined />,
        label: 'Solicitudes CNT',
      },
    ],
  },
  {
    key: '/tablas-maestras',
    icon: <DatabaseOutlined />,
    label: 'Tablas Maestras',
  },
];

export const Sidebar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const handleMenuClick: MenuProps['onClick'] = (e) => {
    navigate(e.key);
  };

  return (
    <Sider
      width={240}
      style={{
        background: '#001529',
        minHeight: '100vh',
      }}
    >
      <div style={{
        padding: '20px',
        borderBottom: '1px solid #374151',
      }}>
        <h2 style={{
          fontSize: '20px',
          fontWeight: 600,
          color: 'white',
          margin: 0,
        }}>
          PBA Term
        </h2>
      </div>
      <Menu
        mode="inline"
        selectedKeys={[location.pathname]}
        items={menuItems}
        onClick={handleMenuClick}
        style={{
          background: '#001529',
          borderRight: 'none',
        }}
        theme="dark"
      />
    </Sider>
  );
};
