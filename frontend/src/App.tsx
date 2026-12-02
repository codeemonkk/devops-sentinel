import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { MonitoringProvider } from './lib/MonitoringContext'
import Overview from './pages/Overview'
import System from './pages/System'
import Applications from './pages/Applications'
import Alerts from './pages/Alerts'
import Settings from './pages/Settings'

export default function App() {
  return (
    // Opt into React Router v7 behaviour now (silences the v6 future-flag console warnings).
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <MonitoringProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/system" element={<System />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </MonitoringProvider>
    </BrowserRouter>
  )
}
