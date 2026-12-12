import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { catalogUrl, scrollToCatalog } from "../../../utils/catalog";
import { productLabel, useNavData } from "../use-nav-data";
import "./MobileMenu.css";

const SOCIAL_LINKS = [
    {
        label: "Instagram",
        href: "https://www.instagram.com/puhensvqt/",
        icon: "/images/instagram-logo.svg",
    },
    {
        label: "Facebook",
        href: "https://www.facebook.com/puhensvqt/",
        icon: "/images/facebook-logo.svg",
    },
    {
        label: "TikTok",
        href: "https://www.tiktok.com/@puhensvqt",
        icon: "/images/tik-tok-logo.png",
    },
];

const SECTION_LINKS = [
    { id: "how-it-works-title", label: "Как поръчвам" },
    { id: "faqs", label: "Въпроси" },
    { id: "contact-us", label: "Свържи се с нас" },
];

function Icon({ children, size = 22 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {children}
        </svg>
    );
}

// Страничното меню за телефон: видове подаръци, поводи и полезни връзки.
export default function MobileMenu({ products, open, onClose }) {
    const navigate = useNavigate();
    const closeRef = useRef(null);
    const [occasionsOpen, setOccasionsOpen] = useState(false);
    const { types, occasions } = useNavData(products);

    // Докато менюто е отворено: страницата отдолу не се превърта, Esc го затваря,
    // а фокусът отива на бутона за затваряне.
    useEffect(() => {
        if (!open) return undefined;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        closeRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === "Escape") onClose();
        };
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open, onClose]);

    if (!open) return null;

    const handlePick = () => {
        onClose();
        scrollToCatalog();
    };

    // Секциите „Как поръчвам“, „Въпроси“ и „Свържи се с нас“: ако ги няма
    // на тази страница, отиваме на началната.
    const goToSection = (event, id) => {
        event.preventDefault();
        onClose();

        const scroll = () =>
            document
                .getElementById(id)
                ?.scrollIntoView({ behavior: "smooth", block: "start" });

        if (document.getElementById(id)) {
            scroll();
        } else {
            navigate("/");
            window.setTimeout(scroll, 150);
        }
    };

    return (
        <>
            <button
                type="button"
                className="mobile-menu-overlay"
                aria-label="Затвори менюто"
                tabIndex={-1}
                onClick={onClose}
            />

            <div
                className="mobile-menu"
                id="mobile-menu"
                role="dialog"
                aria-modal="true"
                aria-label="Меню"
            >
                <div className="mobile-menu-head">
                    <img src="/images/logo-puhen-svyat.png" alt="Пухен Свят" />
                    <button
                        ref={closeRef}
                        type="button"
                        className="mobile-menu-icon"
                        aria-label="Затвори менюто"
                        onClick={onClose}
                    >
                        <Icon>
                            <path d="M6 6l12 12M18 6L6 18" />
                        </Icon>
                    </button>
                </div>

                <div className="mobile-menu-body">
                    <Link to={catalogUrl()} className="mobile-menu-all" onClick={handlePick}>
                        Всички подаръци
                        <Icon size={18}>
                            <path d="M5 12h14M13 6l6 6-6 6" />
                        </Icon>
                    </Link>

                    <p className="mobile-menu-title">Подаръци по вид</p>

                    <div className="mobile-menu-types">
                        {types.map((type) => (
                            <Link
                                key={type.key}
                                to={catalogUrl({ vid: type.key })}
                                className="mobile-menu-type"
                                onClick={handlePick}
                            >
                                <img src={type.image} alt="" loading="lazy" />
                                <span>
                                    <b>{type.label}</b>
                                    <small>
                                        {type.count} {productLabel(type.count)}
                                    </small>
                                </span>
                            </Link>
                        ))}
                    </div>

                    <button
                        type="button"
                        className={`mobile-menu-accordion ${occasionsOpen ? "open" : ""}`}
                        aria-expanded={occasionsOpen}
                        aria-controls="mobile-menu-occasions"
                        onClick={() => setOccasionsOpen((current) => !current)}
                    >
                        Поводи
                        <Icon size={16}>
                            <path d="M6 9l6 6 6-6" />
                        </Icon>
                    </button>

                    {occasionsOpen && (
                        <ul className="mobile-menu-occasions" id="mobile-menu-occasions">
                            {occasions.map((occasion) => (
                                <li key={occasion.id}>
                                    <Link
                                        to={catalogUrl({ povod: occasion.slug })}
                                        onClick={handlePick}
                                    >
                                        {occasion.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}

                    <nav className="mobile-menu-links" aria-label="Още">
                        {SECTION_LINKS.map((link) => (
                            <a
                                key={link.id}
                                href={`/#${link.id}`}
                                onClick={(event) => goToSection(event, link.id)}
                            >
                                {link.label}
                            </a>
                        ))}
                    </nav>

                    <div className="mobile-menu-social">
                        {SOCIAL_LINKS.map((link) => (
                            <a
                                key={link.label}
                                href={link.href}
                                aria-label={link.label}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <img src={link.icon} alt="" />
                            </a>
                        ))}
                    </div>
                </div>
            </div>
        </>
    );
}
