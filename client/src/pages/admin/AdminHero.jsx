import AdminHeader from "../../components/admin/admin-header/AdminHeader";
import HeroEditor from "../../components/admin/hero-editor/HeroEditor";

export default function AdminHero() {
    return (
        <div className="admin-page">
            <AdminHeader />
            <HeroEditor />
        </div>
    );
}
