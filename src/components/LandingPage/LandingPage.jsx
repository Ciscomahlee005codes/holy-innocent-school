import { useEffect, useState } from "react";
import "./LandingPage.css";
import { supabase } from "../../lib/supabase.js";
import { getAnnouncementImageUrl } from "../../lib/announcementImages.js";
import { SCHOOL_NAME } from "../../lib/school.js";
import SchoolLogo from "../SchoolLogo.jsx";
import learningTogetherImage from "../../assets/Holy-inn-image2.jpeg";
import curiosityImage from "../../assets/Holy-inn-image1.jpeg";
import communityImage from "../../assets/Holy-inn-image3.jpeg";
import proprietorImage from "../../assets/Principal.jpeg";

const ALUMNI_GROUP_URL =
  "https://chat.whatsapp.com/ItTvHLGkbHM7DEQY5PgQpv?s=cl&p=i&iam=2";

const NAV = [
  { href: "#lp-vision", label: "Vision & mission" },
  { href: "#lp-about", label: "About us" },
  { href: "#lp-community", label: "School life" },
  { href: "#lp-proprietor", label: "Proprietor" },
  { href: "#lp-announcements", label: "Events" },
  { href: "#lp-contact", label: "Visit us" },
];

const COMMITMENTS = [
  {
    title: "Faith and spiritual formation",
    text: "Rooted in Christ and the teachings of the Catholic Church, we nurture faith through daily practice and our weekly Friday Holy Mass, with the guidance of our priests and seminarians.",
  },
  {
    title: "Academic excellence",
    text: "Across Pre-Nursery, Nursery, Primary and Secondary, effective teaching encourages critical thinking, creativity, communication and problem-solving—not simply passing examinations.",
  },
  {
    title: "Moral discipline",
    text: "We cultivate honesty, obedience, respect, responsibility, punctuality, kindness and self-discipline, giving character formation the same importance as academic achievement.",
  },
  {
    title: "Physical development",
    text: "Sports and recreation build fitness, teamwork and sportsmanship, with opportunities including football, badminton, volleyball, table tennis and chess.",
  },
  {
    title: "Leadership and creativity",
    text: "Clubs and extracurricular activities help students discover their talents, find their voice and grow in confidence. Our Word Builders Club develops reading, public speaking and communication.",
  },
  {
    title: "A safe, nurturing environment",
    text: "A secured, gated campus, round-the-clock security oversight, clean sanitary facilities and an on-site canteen support students’ safety, dignity and wellbeing.",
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
          <a className="lp-brand" href="#lp-top" onClick={closeMenu} aria-label={`${SCHOOL_NAME} home`}>
            <SchoolLogo className="lp-brand-logo" />
            <span className="lp-brand-name">
              {SCHOOL_NAME}
              <small>Official School Website</small>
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

      <a
        className="lp-alumni-float"
        href={ALUMNI_GROUP_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="Join the Holy Innocent Group of Schools General Alumni WhatsApp group"
      >
        Join Alumni Group <span aria-hidden="true">↗</span>
      </a>

      <main id="lp-main">
        <section className="lp-hero" aria-labelledby="lp-hero-title">
          <div className="lp-hero-photo" role="img" aria-label="Students learning together at school" />
          <div className="lp-hero-shade" />
          <div className="lp-wrap lp-hero-content">
            <p className="lp-eyebrow"><span /> {SCHOOL_NAME}</p>
            <h1 id="lp-hero-title">By Learning<br /><em>We Become Wise.</em></h1>
            <p className="lp-hero-copy">
              Forming Minds, Building Character, Inspiring Excellence and Nurturing Faith.
            </p>
            <div className="lp-cta-row">
              <a className="lp-btn lp-btn-gold" href="#lp-vision">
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

        <section className="lp-vision" id="lp-vision" aria-labelledby="lp-vision-title">
          <div className="lp-wrap">
            <div className="lp-section-heading">
              <div>
                <span className="lp-section-kicker">Our direction</span>
                <h2 id="lp-vision-title">A clear purpose for every learner.</h2>
              </div>
              <p>Rooted in Catholic faith, committed to excellence and the growth of the whole child.</p>
            </div>
            <div className="lp-vision-grid">
              <article className="lp-vision-card">
                <span className="lp-vision-index">01 / Vision</span>
                <h3>Our Vision Statement</h3>
                <p>
                  To be a leading Catholic educational institution distinguished by academic excellence,
                  strong moral values, sound Christian formation and holistic human development, where
                  every child is inspired to discover their God-given potential, grow in wisdom, embrace
                  truth, pursue excellence and become a responsible, compassionate and purposeful leader
                  in society.
                </p>
                <p>
                  We envision a generation of intellectually equipped, morally upright, spiritually
                  grounded and socially responsible individuals who will transform their communities and
                  contribute meaningfully to the Church, the nation and the world.
                </p>
              </article>
              <article className="lp-vision-card lp-vision-card-featured">
                <span className="lp-vision-index">02 / Mission</span>
                <h3>Our Mission Statement</h3>
                <p>
                  At {SCHOOL_NAME}, our mission is to provide quality,
                  inclusive and holistic Catholic education that nurtures the intellectual, spiritual,
                  moral, emotional, physical and social development of every child, from the formative
                  years of Pre-Nursery through Nursery, Primary and Secondary education.
                </p>
                <p>
                  Guided by the teachings of Jesus Christ and the values of the Catholic faith, we are
                  committed to raising children who not only excel academically but also demonstrate
                  integrity, discipline, humility, compassion, respect, selflessness and reverence for God.
                </p>
                <p>
                  We strive to create a safe, secure, disciplined and stimulating learning environment
                  where dedicated teachers, Catholic priests, seminarians and other committed educators
                  work together to inspire curiosity, encourage creativity, develop talents and prepare
                  our students to meet the challenges of an ever-changing world.
                </p>
                <p>
                  Through sound academic instruction, Christian worship, character formation,
                  extracurricular activities, leadership opportunities and practical learning
                  experiences, we empower our students to become independent thinkers, confident
                  communicators, responsible citizens and courageous ambassadors of truth and goodness.
                </p>
                <p>
                  Above all, we believe that education must go beyond the acquisition of certificates and
                  the accumulation of knowledge. It must shape the conscience, strengthen the character
                  and illuminate the soul. We therefore seek to raise a generation that understands that
                  true greatness is measured not only by what one knows or achieves but also by the
                  goodness one brings into the lives of others.
                </p>
                <p>
                  At {SCHOOL_NAME}, we do not merely prepare children for examinations;
                  we prepare them for life, service, leadership and eternity.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="lp-about" id="lp-about" aria-labelledby="lp-about-title">
          <div className="lp-wrap lp-about-grid">
            <div className="lp-about-intro">
              <span className="lp-section-kicker">About us</span>
              <h2 id="lp-about-title">Education of the Mind, Formation of the Heart</h2>
              <p>
                At {SCHOOL_NAME}, we believe that a truly educated child is one whose
                mind has been enlightened, whose character has been refined, whose faith has been nurtured
                and whose talents have been developed for the service of humanity.
              </p>
              <p>
                Our educational philosophy is founded on the conviction that intellectual excellence
                without moral discipline is incomplete, just as knowledge without wisdom cannot fulfil
                its highest purpose.
              </p>
              <p>
                Our motto, “By Learning We Become Wise,” expresses the very heart of our educational
                mission. We believe that learning should produce more than intelligence; it should
                produce wisdom, good judgment, sound character and the courage to do what is right.
              </p>
              <p>
                We therefore place equal importance on academic achievement, spiritual growth, moral
                discipline, physical development and social responsibility.
              </p>
            </div>
            <div className="lp-about-commitment">
              <span className="lp-section-kicker">Our commitment</span>
              <h2>Holistic development for every child.</h2>
              <p>
                Every child is unique, gifted and endowed with the potential to achieve greatness. We
                provide opportunities and experiences that develop the whole person.
              </p>
            </div>
          </div>
          <div className="lp-wrap lp-commitment-grid">
            {COMMITMENTS.map((commitment, index) => (
                <article className="lp-commitment-card" key={commitment.title}>
                  <span className="lp-value-number">0{index + 1}</span>
                  <h3>{commitment.title}</h3>
                  <p>{commitment.text}</p>
                </article>
            ))}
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

        <section className="lp-proprietor" id="lp-proprietor" aria-labelledby="lp-proprietor-title">
          <div className="lp-wrap lp-proprietor-grid">
            <img
              className="lp-proprietor-photo"
              src={proprietorImage}
              alt="Very Rev. Fr. Clifford Okwudili Ojukwu"
              loading="lazy"
            />
            <div className="lp-proprietor-copy">
              <span className="lp-section-kicker">A message from the proprietor</span>
              <h2 id="lp-proprietor-title">Education is an investment in humanity.</h2>
              <p>
                Education is one of the greatest investments we can make in the future of humanity. At {SCHOOL_NAME},
                we recognise that our responsibility extends far beyond
                the classroom. We are entrusted with the formation of young minds, the nurturing of young
                hearts and the preparation of future generations who will shape the destiny of our society.
              </p>
              <p>
                Our desire is to raise children who are not only academically competent but also
                spiritually conscious, morally upright, compassionate and courageous enough to make a
                positive difference in the world.
              </p>
              <p>
                We believe that every child deserves an opportunity to discover their potential, develop
                their gifts and grow into the person God created them to be.
              </p>
              <p>
                As we continue this noble mission, we invite parents, guardians and all people of goodwill
                to partner with us in building a generation whose knowledge is guided by wisdom, whose
                ambition is governed by integrity and whose lives are inspired by faith.
              </p>
              <p>
                May the Holy Innocents, our heavenly patrons, continue to intercede for our school
                community and may God bless every child entrusted to our care.
              </p>
              <p className="lp-proprietor-signature">
                <strong>Very Rev. Fr. Clifford Okwudili Ojukwu</strong>
                <span>Proprietor, {SCHOOL_NAME}</span>
              </p>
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
              <p>Keep up with the latest news and upcoming dates at {SCHOOL_NAME}.</p>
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
                <SchoolLogo className="lp-brand-logo" />
                <span className="lp-brand-name">{SCHOOL_NAME}<small>Official School Website</small></span>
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
              <a href="#lp-vision">Vision & mission</a>
              <a href="#lp-about">About us</a>
              <a href="#lp-community">School life</a>
              <a href="#lp-proprietor">Proprietor’s message</a>
              <a href="#lp-announcements">Events</a>
              <a href={loginHref}>Staff portal</a>
            </div>
          </div>
          <div className="lp-footer-bottom">
            <span>© {new Date().getFullYear()} {SCHOOL_NAME}</span>
            <a href="#lp-top">Back to top ↑</a>
          </div>
        </div>
      </footer>
    </div>
  );
}