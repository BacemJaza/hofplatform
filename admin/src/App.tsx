import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { Layout } from "@/components/Layout";
import { ProtectedRoute, PublicOnlyRoute } from "@/components/ProtectedRoute";
import { LoginPage } from "@/pages/LoginPage";
import { ProductsPage } from "@/pages/ProductsPage";
import { ProductFormPage } from "@/pages/ProductFormPage";
import { OrdersPage } from "@/pages/OrdersPage";
import { OrderFormPage } from "@/pages/OrderFormPage";
import { PreOrdersPage } from "@/pages/PreOrdersPage";
import { MessagesPage } from "@/pages/MessagesPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { SalesPage } from "@/pages/SalesPage";
import { FacturationPage } from "@/pages/FacturationPage";
import { ExpenseFormPage } from "@/pages/ExpenseFormPage";
import { DiscountsPage } from "@/pages/DiscountsPage";
import { DiscountFormPage } from "@/pages/DiscountFormPage";
import { CollaboratorsPage } from "@/pages/CollaboratorsPage";
import { CollaboratorFormPage } from "@/pages/CollaboratorFormPage";
import { CollaboratorDetailPage } from "@/pages/CollaboratorDetailPage";

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Navigate to="/products" replace />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/new" element={<ProductFormPage />} />
              <Route path="/products/:id/edit" element={<ProductFormPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/new" element={<OrderFormPage />} />
              <Route path="/orders/:id/edit" element={<OrderFormPage />} />
              <Route path="/discounts" element={<DiscountsPage />} />
              <Route path="/discounts/new" element={<DiscountFormPage />} />
              <Route path="/discounts/:id/edit" element={<DiscountFormPage />} />
              <Route path="/collaborators" element={<CollaboratorsPage />} />
              <Route path="/collaborators/new" element={<CollaboratorFormPage />} />
              <Route path="/collaborators/:id/edit" element={<CollaboratorFormPage />} />
              <Route path="/collaborators/:id" element={<CollaboratorDetailPage />} />
              <Route path="/sales" element={<SalesPage />} />
              <Route path="/facturation" element={<FacturationPage />} />
              <Route path="/facturation/new" element={<ExpenseFormPage />} />
              <Route path="/facturation/:id/edit" element={<ExpenseFormPage />} />
              <Route path="/pre-orders" element={<PreOrdersPage />} />
              <Route path="/messages" element={<MessagesPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/products" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
