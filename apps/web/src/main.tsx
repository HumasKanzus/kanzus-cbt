import {GradingPage} from '@/pages/grading-page';
import { EnginePage, ProctorPage } from '@/pages/engine-page';
import { ExamPage } from '@/pages/exam-page';
import { QuestionBankPage } from '@/pages/question-bank-page';
import { AcademicPage, AcademicImportPage } from '@/pages/academic-page';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Link, Route } from 'react-router-dom';
import './styles.css';
import { AuthProvider } from '@/hooks/use-auth';
import { AccountLayout, AuthGate } from '@/components/auth-layout';
import { LoginPage } from '@/pages/login-page';
import { DashboardPage, ProfilePage, SettingsPage, UnitsPage } from '@/pages/account-pages';
import { AccountsPage } from '@/pages/accounts-page';
import { AuditPage } from '@/pages/audit-page';

const HomePage = React.lazy(() => import('@/pages/home-page').then(module => ({ default: module.HomePage })));
const router = createBrowserRouter(createRoutesFromElements(<><Route path="/" element={<HomePage />} /><Route path="/login" element={<LoginPage />} /><Route path="/take/:unitId/:id" element={<AuthGate roles={['STUDENT']}><EnginePage /></AuthGate>} /><Route element={<AuthGate><AccountLayout /></AuthGate>}><Route path="/grading" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><GradingPage /></AuthGate>} /><Route path="/grading/:unitId/:examId" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><GradingPage /></AuthGate>} /><Route path="/grading/:unitId/:examId/results/:id" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><GradingPage /></AuthGate>} /><Route path="/proctor/:unitId/:examId" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><ProctorPage /></AuthGate>} /><Route path="/exams" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><ExamPage /></AuthGate>} /><Route path="/exams/:unitId/:id" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><ExamPage /></AuthGate>} /><Route path="/question-banks" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><QuestionBankPage /></AuthGate>} /><Route path="/question-banks/:unitId/:bankId" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><QuestionBankPage /></AuthGate>} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/units" element={<UnitsPage />} /><Route path="/profile" element={<ProfilePage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="/academic/:page" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT','TEACHER']}><AcademicPage /></AuthGate>} /><Route path="/academic/import" element={<AuthGate roles={['SUPER_ADMIN','ADMIN_UNIT']}><AcademicImportPage /></AuthGate>} /><Route element={<AuthGate roles={['SUPER_ADMIN', 'ADMIN_UNIT']} />}><Route path="/accounts" element={<AccountsPage />} /><Route path="/audit" element={<AuditPage />} /></Route></Route><Route path="*" element={<main className="not-found"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke beranda</Link></main>} /></>));
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><AuthProvider><React.Suspense fallback={<main className="not-found" role="status">Memuat KANZUS CBT…</main>}><RouterProvider router={router} /></React.Suspense></AuthProvider></React.StrictMode>);
