import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components'
import Assistant from './Assistant'
import PageMotion from './PageMotion'
import ScrollButtons from './ScrollButtons'
import PageTransition from './PageTransition'
import AppShell from './AppShell'
import Home from './pages/Home'
import About from './pages/About'
import Services from './pages/Services'
import Recruitment from './pages/Recruitment'
import Contact from './pages/Contact'
import Auth from './pages/Auth'
import Space from './pages/Space'
import Legal from './pages/Legal'
import { ForgotPassword, ResetPassword } from './pages/PasswordReset'
import Admin from './pages/Admin'
import Offers from './pages/Offers'
import Consultant from './pages/Consultant'
import Dossier from './pages/Dossier'
import Company from './pages/Company'
import Test from './pages/Test'
import Passport from './pages/Passport'
import Field from './pages/Field'
import NotificationsPage from './Notifications'
import Docs from './pages/Docs'
import Developers from './pages/Developers'

export default function App() {
  return (
    <Layout>
      <AppShell><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/a-propos" element={<About />} />
        <Route path="/services" element={<Services />} />
        <Route path="/recrutement" element={<Recruitment />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/inscription" element={<Auth mode="register" />} />
        <Route path="/connexion" element={<Auth mode="login" />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/reinitialiser" element={<ResetPassword />} />
        <Route path="/confidentialite" element={<Legal doc="confidentialite" />} />
        <Route path="/conditions" element={<Legal doc="conditions" />} />
        <Route path="/mentions-legales" element={<Legal doc="mentions" />} />
        <Route path="/espace" element={<Space />} />
        <Route path="/offres" element={<Offers />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/documentation" element={<Docs />} />
        <Route path="/developpeurs" element={<Developers />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/terrain" element={<Field />} />
        <Route path="/p/:slug" element={<Passport />} />
        <Route path="/test/:id" element={<Test />} />
        <Route path="/entreprise" element={<Company />} />
        <Route path="/admin/dossier/:id" element={<Dossier />} />
        <Route path="/entreprise/besoin/:id" element={<Consultant />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></AppShell>
      <PageMotion />
      <PageTransition />
      <Assistant />
      <ScrollButtons />
    </Layout>
  )
}
