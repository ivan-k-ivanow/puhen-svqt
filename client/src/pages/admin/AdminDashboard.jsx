import AdminHeader from "../../components/admin/admin-header/AdminHeader";
import Dashboard from "../../components/admin/dashboard/Dashboard";

export default function AdminDashboard() {
    return (
        <div className="admin-page">
            <AdminHeader />
            <Dashboard />
        </div>
    );
}
