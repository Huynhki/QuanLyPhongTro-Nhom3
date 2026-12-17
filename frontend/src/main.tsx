import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { z } from 'zod';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './styles.css';
import { applyCssVars, theme } from './theme';
import App from './App';

// Modal.confirm và message gọi tĩnh nằm ngoài cây React nên phải nhận chủ đề tại đây
ConfigProvider.config({ holderRender: c => <ConfigProvider locale={viVN} theme={theme}>{c}</ConfigProvider> });
dayjs.locale('vi');
z.setErrorMap((i, c) => ({ message: i.code === 'invalid_type' && i.received === 'undefined' ? 'Không được để trống' : c.defaultError })); // thay câu mặc định tiếng Anh
applyCssVars();
const qc = new QueryClient({ defaultOptions: { queries: { retry: (n, e: any) => e?.status >= 500 && n < 1, refetchOnWindowFocus: false } } });
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider theme={theme} locale={viVN}>
      <AntApp>
        <QueryClientProvider client={qc}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);
