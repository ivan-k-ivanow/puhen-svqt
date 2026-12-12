import "./Hero.css";

export default function Hero() {
    return (
        <section className="hero" id="hero" aria-labelledby="hero-title">
            <div className="hero-inner">
                <h1 id="hero-title">
                    Персонализирани подаръци,{" "}
                    <span className="hero-script">създадени да се помнят</span>
                </h1>

                <p className="hero-lead">
                    Букети, рамки, кутии и куполи за всеки повод – изработени
                    специално за вашия човек.
                </p>

                <a href="#products" className="hero-button">
                    Открий своя подарък
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                </a>
            </div>
        </section>
    );
}
