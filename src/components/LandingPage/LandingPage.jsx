import { useEffect, useState } from "react";
import "./LandingPage.css";
import { supabase } from "../../lib/supabase.js";
import { getAnnouncementImageUrl } from "../../lib/announcementImages.js";
import learningTogetherImage from "../../assets/Holy-inn-image2.jpeg";
import curiosityImage from "../../assets/Holy-inn-image1.jpeg";
import communityImage from "../../assets/Holy-inn-image3.jpeg";
import schoolImage from "../../assets/Holy-inn-image6.jpeg";

const NAV = [
  { href: "#lp-about", label: "Our school" },
  { href: "#lp-learning", label: "Learning" },
  { href: "#lp-community", label: "School life" },
  { href: "#lp-announcements", label: "Events & notices" },
  { href: "#lp-contact", label: "Visit us" },
];

const PILLARS = [
  {
    number: "01",
    title: "A love of learning",
    text: "Curiosity, effort and good teaching help every learner build strong foundations for the future.",
  },
  {
    number: "02",
    title: "Character for life",
    text: "We value kindness, responsibility and respect—in the classroom and in the wider community.",
  },
  {
    number: "03",
    title: "Room to flourish",
    text: "School is more than lessons. It is a place to discover interests, build confidence and make friends.",
  },
];

const SCHOOL_LIFE = [
  {
    title: "Learning together",
    text: "A welcoming classroom is where questions, ideas and new possibilities begin.",
    image: learningTogetherImage,
    alt: "Students learning together in a bright classroom",
  },
  {
    title: "Curiosity in action",
    text: "Explore new skills, take on challenges and celebrate the progress made along the way.",
    image: curiosityImage,
    alt: "Teacher helping students with their classwork",
  },
  {
    title: "Growing as a community",
    text: "A strong school community is built through friendship, encouragement and shared purpose.",
    image: communityImage,
    alt: "Young students sharing a moment together",
  },
];

const eventDateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function Crest() {
  return (
    <svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
      <path d="M24 3 42 10v13c0 11-7.3 18.7-18 22C13.3 41.7 6 34 6 23V10z" fill="#c59a4a" />
      <path d="M24 12v23M15 20h18" stroke="#173c30" strokeWidth="3" strokeLinecap="round" />
      <path d="m18 31 6 4 6-4" fill="none" stroke="#173c30" strokeWidth="2" />
    </svg>
  );
}

export default function LandingPage({ loginHref = "/login" }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);
  const [announcementError, setAnnouncementError] = useState("");
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    let active = true;

    async function loadAnnouncements() {
      const { data, error } = await supabase
        .from("announcements")
        .select("id, title, type, event_date, body, image_path, image_alt, created_at")
        .order("created_at", { ascending: false })
        .limit(12);
      if (!active) return;
      if (error) setAnnouncementError("Events and announcements are temporarily unavailable.");
      else {
        setAnnouncements(data ?? []);
        setAnnouncementError("");
      }
      setAnnouncementsLoading(false);
    }

    loadAnnouncements();
    const channel = supabase
      .channel("landing-announcements")
      .on("postgres_changes", { event: "*", schema: "public", table: "announcements" }, loadAnnouncements)
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="lp" id="lp-top">
      <a className="lp-skip" href="#lp-main">
        Skip to content
      </a>

      <div className="lp-topline">
        <div className="lp-wrap lp-topline-inner">
          <span>Amagunze · Nkanu East · Enugu State</span>
          <a href="#lp-contact">Plan a visit <span aria-hidden="true">↗</span></a>
        </div>
      </div>

      <header className="lp-header">
        <div className="lp-wrap lp-header-row">
          <a className="lp-brand" href="#lp-top" onClick={closeMenu} aria-label="Holy Innocents Secondary School home">
            <Crest />
            <span className="lp-brand-name">
              Holy Innocents
              <small>Secondary School · Amagunze</small>
            </span>
          </a>
          <button
            className="lp-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="lp-nav"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span>{menuOpen ? "Close" : "Menu"}</span>
            <span className="lp-menu-icon" aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
          </button>
          <nav id="lp-nav" className={menuOpen ? "lp-nav lp-open" : "lp-nav"} aria-label="Main navigation">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} onClick={closeMenu}>
                {item.label}
              </a>
            ))}
            <a className="lp-btn lp-btn-small" href={loginHref}>
              Staff portal <span aria-hidden="true">↗</span>
            </a>
          </nav>
        </div>
      </header>

      <main id="lp-main">
        <section className="lp-hero" aria-labelledby="lp-hero-title">
          <div className="lp-hero-photo" role="img" aria-label="Students learning together at school" />
          <div className="lp-hero-shade" />
          <div className="lp-wrap lp-hero-content">
            <p className="lp-eyebrow"><span /> Welcome to Holy Innocents</p>
            <h1 id="lp-hero-title">A place to learn,<br />grow <em>and belong.</em></h1>
            <p className="lp-hero-copy">
              Building bright futures through learning, character and community in Amagunze.
            </p>
            <div className="lp-cta-row">
              <a className="lp-btn lp-btn-gold" href="#lp-about">
                Discover our school <span aria-hidden="true">→</span>
              </a>
              <a className="lp-hero-link" href="#lp-contact">
                Come and visit <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
          <div className="lp-hero-caption">
            <span className="lp-caption-rule" />
            <span>Learning with purpose, every day</span>
          </div>
        </section>

        <section className="lp-intro" id="lp-about">
          <div className="lp-wrap lp-intro-grid">
            <div className="lp-intro-label">
              <span className="lp-section-kicker">Our school</span>
              <img
                className="lp-intro-school-image"
                src={schoolImage}
                alt="Students gathered outside Holy Innocents Secondary School"
                loading="lazy"
              />
              <span className="lp-ornament" aria-hidden="true">✳</span>
            </div>
            <div className="lp-intro-copy">
              <h2>Grounded in good values.<br /><em>Ready for what’s next.</em></h2>
              <p>
                Holy Innocents Secondary School is part of the Amagunze community.
                We believe education should nurture the whole person—helping young
                people gain knowledge, confidence and a sense of responsibility.
              </p>
              <a className="lp-text-link" href="#lp-learning">What matters to us <span aria-hidden="true">→</span></a>
            </div>
          </div>
        </section>

        <section className="lp-values" id="lp-learning">
          <div className="lp-wrap">
            <div className="lp-section-heading">
              <div>
                <span className="lp-section-kicker">The foundations</span>
                <h2>Growing into your best self.</h2>
              </div>
              <p>A school experience shaped by high hopes, strong values and care for one another.</p>
            </div>
            <div className="lp-values-grid">
              {PILLARS.map((pillar) => (
                <article className="lp-value" key={pillar.number}>
                  <span className="lp-value-number">{pillar.number}</span>
                  <span className="lp-value-mark" aria-hidden="true">✳</span>
                  <h3>{pillar.title}</h3>
                  <p>{pillar.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-community" id="lp-community">
          <div className="lp-wrap">
            <div className="lp-section-heading lp-community-heading">
              <div>
                <span className="lp-section-kicker">Beyond the classroom</span>
                <h2>School is a shared journey.</h2>
              </div>
              <p>Every day brings a chance to learn something new and become part of something bigger.</p>
            </div>
            <div className="lp-life-grid">
              {SCHOOL_LIFE.map((item, index) => (
                <article className={`lp-life-card lp-life-card-${index + 1}`} key={item.title}>
                  <div className="lp-life-image">
                    <img src={item.image} alt={item.alt} loading="lazy" />
                    <span className="lp-life-index">0{index + 1}</span>
                  </div>
                  <div className="lp-life-copy">
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="lp-announcements-title" className="lp-announcements" id="lp-announcements">
          <div className="lp-wrap">
            <div className="lp-section-heading">
              <div>
                <span className="lp-section-kicker">From the school</span>
                <h2 id="lp-announcements-title">Events & announcements.</h2>
              </div>
              <p>Keep up with the latest news and upcoming dates at Holy Innocents.</p>
            </div>
            {announcementsLoading ? (
              <p className="lp-announcements-empty" role="status">Loading updates…</p>
            ) : announcementError ? (
              <p className="lp-announcements-empty" role="status">{announcementError}</p>
            ) : announcements.length === 0 ? (
              <p className="lp-announcements-empty">There are no new updates right now. Please check back soon.</p>
            ) : (
              <div className="lp-announcements-grid">
                {announcements.map((item) => (
                  <article className="lp-announcement-card" key={item.id}>
                    {item.image_path && (
                      <div className="lp-announcement-image">
                        <img
                          alt={item.image_alt || ""}
                          loading="lazy"
                          src={getAnnouncementImageUrl(item.image_path)}
                        />
                      </div>
                    )}
                    <div className="lp-announcement-meta">
                      <span>{item.type === "event" ? "Upcoming event" : "Announcement"}</span>
                      {item.event_date && (
                        <time dateTime={item.event_date}>
                          {eventDateFormat.format(new Date(`${item.event_date}T00:00:00`))}
                        </time>
                      )}
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="lp-results" aria-labelledby="lp-results-title">
          <div className="lp-wrap lp-results-inner">
            <div>
              <span className="lp-section-kicker">For our school team</span>
              <h2 id="lp-results-title">Learning deserves to be recognised.</h2>
              <p>Staff can securely access the results portal to manage student assessments and records.</p>
            </div>
            <a className="lp-btn lp-btn-light" href={loginHref}>Visit staff portal <span aria-hidden="true">↗</span></a>
          </div>
          <span className="lp-results-watermark" aria-hidden="true">H</span>
        </section>
      </main>

      <footer className="lp-footer" id="lp-contact">
        <div className="lp-wrap">
          <div className="lp-footer-main">
            <div className="lp-footer-brand">
              <a className="lp-brand" href="#lp-top">
                <Crest />
                <span className="lp-brand-name">Holy Innocents<small>Secondary School · Amagunze</small></span>
              </a>
              <p>Helping every student learn, grow and find their way forward.</p>
            </div>
            <div className="lp-footer-address">
              <span className="lp-section-kicker">Find us</span>
              <p>Amagunze, Nkanu East<br />Enugu State, Nigeria</p>
              <a href="https://maps.google.com/?q=Amagunze%2C+Enugu%2C+Nigeria" target="_blank" rel="noreferrer">
                Get directions <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div className="lp-footer-links">
              <span className="lp-section-kicker">Explore</span>
              <a href="#lp-about">Our school</a>
              <a href="#lp-learning">Learning</a>
              <a href="#lp-community">School life</a>
              <a href="#lp-announcements">Events & notices</a>
              <a href={loginHref}>Staff portal</a>
            </div>
          </div>
          <div className="lp-footer-bottom">
            <span>© {new Date().getFullYear()} Holy Innocents Secondary School</span>
            <a href="#lp-top">Back to top ↑</a>
          </div>
        </div>
      </footer>
    </div>
  );
}