import type { ReactNode } from "react";
import Nav from "@/components/Nav";
import ParticleCycler from "@/components/ParticleCycler";
import ParticleText from "@/components/ParticleText";
import PixelGlyph from "@/components/PixelGlyph";
import PixelHero from "@/components/PixelHero";
import {
  about,
  certifications,
  education,
  experience,
  profile,
  projects,
  skillGroups,
} from "@/lib/content";

/** Turns **phrase** into <strong>phrase</strong>. */
function emphasize(text: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) => (part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
}

export default function Home() {
  const year = new Date().getFullYear();

  return (
    <>
      <Nav name={profile.name} />

      <main>
        <PixelHero
          photo={profile.photo}
          focus={profile.photoFocus}
          zoom={profile.photoZoom}
          label={`Photo of ${profile.name}, drawn as a grid of pixels`}
        >
          <ParticleCycler words={profile.focus} />
          <ParticleText as="h1">
            {profile.firstName}
            <br />
            {profile.lastName}
          </ParticleText>
          <p className="lead">
            <strong>{profile.role}.</strong>{" "}
            {profile.lead}
          </p>
          <div className="actions">
            <a className="btn btn-primary" href="#experience">
              See my work
            </a>
            <a className="btn btn-ghost" href="#contact">
              Get in touch
            </a>
          </div>
        </PixelHero>

        <section className="band" id="experience" aria-labelledby="experience-title">
          <div className="wrap">
            <h2 id="experience-title" className="sr-only">
              Experience
            </h2>
            {experience.map((r) => (
              <article className="role" key={r.title + r.org}>
                <div>
                  <p className="when">
                    {r.current && <span className="live" aria-hidden="true" />}
                    {r.period}
                  </p>
                  <h3>{r.title}</h3>
                  <p className="org">{r.org}</p>
                </div>
                <ul className="points">
                  {r.points.map((pt) => (
                    <li key={pt}>{emphasize(pt)}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="band" id="work" aria-labelledby="work-title">
          <div className="wrap">
            <header className="band-head">
              <ParticleText as="h2" id="work-title">Projects</ParticleText>
              <p>Voice AI, computer vision and data analysis.</p>
            </header>
            {projects.map((p) => (
              <article className="project" key={p.title}>
                <PixelGlyph name={p.glyph} />
                <div>
                  <p className="when">
                    <span>{p.period}</span>
                    <span>{p.area}</span>
                  </p>
                  <h3>{p.title}</h3>
                  <p className="project-summary">{emphasize(p.summary)}</p>
                  {p.link && (
                    <a className="project-link" href={p.link.href} target="_blank" rel="noreferrer">
                      {p.link.label}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  )}
                </div>
                <div className="project-body">
                  <ul className="points">
                    {p.points.map((pt) => (
                      <li key={pt}>{emphasize(pt)}</li>
                    ))}
                  </ul>
                  <ul className="stack" aria-label="Built with">
                    {p.stack.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="band" id="skills" aria-labelledby="skills-title">
          <div className="wrap">
            <header className="band-head">
              <ParticleText as="h2" id="skills-title">Skills</ParticleText>
              <p>What I use to take a model from prototype to a live conversation.</p>
            </header>
            <div className="skills">
              {skillGroups.map((g) => (
                <div className="skill-group" key={g.title}>
                  <h3>{g.title}</h3>
                  <ul>
                    {g.items.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="band" id="about" aria-labelledby="about-title">
          <div className="wrap">
            <header className="band-head">
              <ParticleText as="h2" id="about-title">About</ParticleText>
            </header>
            <div className="about">
              <div className="about-text">
                {about.map((para) => (
                  <p key={para}>{para}</p>
                ))}
              </div>
              <div className="credentials">
                <h3>Education</h3>
                <ul className="timeline">
                  {education.map((e) => (
                    <li key={e.title}>
                      <span className="when">{e.period}</span>
                      <span className="what">{e.title}</span>
                      <span className="where">{e.org}</span>
                    </li>
                  ))}
                </ul>
                <h3>Certifications</h3>
                <ul className="certs">
                  {certifications.map((c) => (
                    <li key={c.title}>
                      <span>{c.title}</span>
                      <span className="where">{c.org}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="contact" id="contact" aria-labelledby="contact-title">
          <div className="wrap">
            <ParticleText as="h2" id="contact-title">
              Have a model to ship, or a role to fill?
            </ParticleText>
            <div>
              <p className="contact-note">Email is the quickest way to reach me. Based in {profile.location}.</p>
              <a className="contact-email" href={`mailto:${profile.email}`}>
                {profile.email}
              </a>
              <ul className="contact-links">
                {profile.links.map((l) => (
                  <li key={l.label}>
                    <a className="btn btn-ghost" href={l.href} target="_blank" rel="noreferrer">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap">
          <span>
            © {year} {profile.name}
          </span>
          <a href="#top">Back to top</a>
        </div>
      </footer>
    </>
  );
}
