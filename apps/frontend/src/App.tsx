import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from '@/lib/auth'
import { Layout } from '@/components/Layout'
import { MarketList } from '@/pages/MarketList'
import { MarketDetail } from '@/pages/MarketDetail'
import { Portfolio } from '@/pages/Portfolio'
import { CreateMarket } from '@/pages/CreateMarket'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<MarketList />} />
            <Route path="/market/:id" element={<MarketDetail />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/create" element={<CreateMarket />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
