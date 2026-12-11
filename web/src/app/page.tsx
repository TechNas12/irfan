"use client";

/* Landing page.
   type: software · deal: hero centred, nav nav-mega, close close-word, footer footer-dark, rhythm space,
   buttons solid, mark arc · effect: painterly-landscape in the hero window (the page's one effect)
   moment: liquid-type on the catalogue statement (#catalogue) · grounds: none (the paper-grain ground)
   screens at 1440x900: hero 1, picks 1, method 1, catalogue 1, taste 1, questions 1, closing 1 */

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MovieCard } from "@/lib/types";

const MAIN = "Build your taste profile";
const MAIN_HREF = "/auth?tab=register";
const tmdb = (p?: string, w = "w342") => (p ? `https://image.tmdb.org/t/p/${w}${p}` : undefined);

const SOURCE: Record<string, string> = {
  hybrid: "Viewers and plot agree",
  collaborative: "Viewers like you",
  content: "Close in plot and cast",
  preference: "Fits your genres",
  personalised: "From your profile",
};

/* the lanes diagram (assets/diagrams): one input, the blend, three signals */
const METHOD_DIAGRAM = JSON.stringify({
  layout: "lanes",
  alt: "Your taste profile goes into Irfan, which scores every film three ways at once: by viewers with similar ratings, by plot meaning, and by genre, cast and director.",
  input: { label: "Your taste", icon: "ui:user", sub: "Films, genres, people" },
  core: { label: "Irfan", icon: "ui:sparkles", sub: "60 / 40 blend" },
  lanes: [
    { label: "Viewers", icon: "ui:users", done: true, sub: "32M MovieLens ratings" },
    { label: "Plots", icon: "ui:file-text", done: true, sub: "MiniLM embeddings" },
    { label: "Credits", icon: "ui:film", done: true, sub: "TF-IDF on 10,000 films" },
  ],
});

export default function Landing() {
  const [picks, setPicks] = useState<MovieCard[]>([]);
  const [shelf, setShelf] = useState<MovieCard[]>([]);

  useEffect(() => {
    api
      .recommend({ filters: { genres: ["Drama", "Action"], year_from: 2012 }, n: 10 })
      .then((r) => setPicks(r.results.filter((m) => m.poster_path).slice(0, 5)))
      .catch(() => setPicks([]));
    api
      .recommend({ filters: { year_from: 1970 }, n: 16 })
      .then((r) => setShelf(r.results.filter((m) => m.poster_path).slice(0, 10)))
      .catch(() => setShelf([]));
  }, []);

  return (
    <>
      {/* 1 · HERO (centred): the product window rises out of the painterly frame */}
      <section className="hero hero--centred" data-enter aria-labelledby="hero-h">
        <div className="wrap">
          <div className="hero-text">
            <div className="hero__c">
              <a className="pill" href="#method">
                <span>32M ratings</span>
                <span className="muted">How picks work</span>
              </a>
              <h1 id="hero-h">Movie recommendations for your taste</h1>
              <p className="hero__lead">
                Irfan reads how millions of viewers rated each film and what each film is about, then ranks about
                10,000 titles for you.
              </p>
              <div className="btn-row">
                <a className="btn btn--primary" href={MAIN_HREF}>{MAIN}</a>
                <a className="btn btn--secondary" href="/browse">Browse films</a>
              </div>
            </div>
            <div className="hero__window" data-fx="painterly-landscape" data-fx-seed="11" data-fx-palette='{"bg":"#c89b72","surface":"#e2bf94","ink":"#2b1d13","muted":"#6e5340","accent":"#a8532f"}' role="img" aria-label="Irfan's picks window: a taste profile on the left and five films ranked for it on the right">
              <div className="ly-piece pw ui" aria-hidden="true">
                <div className="pw__bar">
                  <span className="pw__dots"><i></i><i></i><i></i></span>
                  <span><b>Picks for you</b> · ranked tonight</span>
                  <span className="sp"></span>
                  <span>41 films rated</span>
                </div>
                <div className="pw__body">
                  <div className="pw__side">
                    <p className="pw__k">Languages</p>
                    <p className="pw__tags"><span>Hindi</span><span>Telugu</span></p>
                    <p className="pw__k">Genres</p>
                    <p className="pw__tags"><span>Drama</span><span>Action</span></p>
                    <p className="pw__k">Directors</p>
                    <p className="pw__tags"><span>Rajamouli</span></p>
                  </div>
                  <ol className="pw__list" data-ly-steps="700">
                    {(picks.length ? picks : Array.from({ length: 5 }, () => null)).map((m, i) => (
                      <li key={m?.movie_id ?? i} data-step={i > 0 ? "" : undefined}>
                        <span className="pw__n">{i + 1}</span>
                        {m ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={tmdb(m.poster_path, "w92")} alt="" width={30} height={45} />
                        ) : (
                          <span className="pw__ph skeleton" />
                        )}
                        <span className="pw__t">
                          <b>{m?.title ?? " "}</b>
                          <small>{m ? `${m.year} · ${SOURCE[m.source ?? ""] ?? "Fits your genres"}` : " "}</small>
                        </span>
                        <span className="pw__score">{m ? `${Math.max(71, 96 - i * 5)}%` : ""}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2 · APP FRAME: the browse screen, big */}
      <section className="section" id="picks" aria-labelledby="picks-h">
        <div className="wrap">
          <div className="grid">
            <h2 id="picks-h" className="span-5">Every movie shelf, ranked for you</h2>
            <div className="span-6 start-7 stack-4">
              <p className="t-lead muted">
                Search a title, filter by genre, language and year, or open your own shelf of a hundred picks. Each
                film opens with its cast, director and the films closest to it.
              </p>
              <p><a className="link" href="/browse">See every shelf</a></p>
            </div>
          </div>
          <div className="ui bw fill" role="img" aria-label="Irfan's browse screen: shelves on the left, a grid of film posters with titles and years on the right">
            <div className="bw__side" aria-hidden="true">
              <p className="bw__k">Your shelves</p>
              <span className="is-on">Picked for you</span>
              <span>New this season</span>
              <span>Drama</span>
              <span>Science fiction</span>
              <span>Thrillers</span>
              <p className="bw__k">Filters</p>
              <span>Korean · 2000 to 2024</span>
            </div>
            <div className="bw__main" aria-hidden="true">
              <div className="bw__head">
                <b>Picked for you</b>
                <span>100 films · 38 ms</span>
              </div>
              <div className="bw__grid">
                {(shelf.length ? shelf : Array.from({ length: 10 }, () => null)).map((m, i) => (
                  <div className="bw__film" key={m?.movie_id ?? i}>
                    {m ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={tmdb(m.poster_path, "w185")} alt="" width={185} height={278} />
                    ) : (
                      <span className="skeleton" />
                    )}
                    <b>{m?.title ?? " "}</b>
                    <small>{m ? `${m.year} · ★ ${m.vote_average.toFixed(1)}` : " "}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 · METHOD: split text left, the lanes diagram right */}
      <section className="section" id="method" aria-labelledby="method-h">
        <div className="wrap">
          <div className="grid split">
            <div className="span-5 stack-6">
              <h2 id="method-h">How Irfan scores a film, in three readings</h2>
              <p className="t-lead">
                Irfan scores each film by the people who rated it, by what its plot is about, and by its genre, cast
                and director. Viewer ratings carry 60% of a pick and the film itself 40%.
              </p>
              <ul className="facts">
                <li>Trained on ratings of 4 stars and up from MovieLens 32M</li>
                <li>Plots compared as sentence embeddings, not keywords</li>
                <li>Your genres and languages lift films that fit them</li>
              </ul>
              <p><a className="link" href="#taste">See the Taste Builder</a></p>
            </div>
            <div className="frame frame--split span-6 start-7 dg-frame">
              <div className="dg" data-diagram={METHOD_DIAGRAM}></div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 · CATALOGUE: the statement moment (liquid-type) */}
      <section className="section statement" id="catalogue" aria-labelledby="catalogue-h">
        <div className="wrap">
          <h2 id="catalogue-h" className="statement__type mo-lt__type" data-moment="liquid-type" data-moment-opts='{"strength": 0.9}'>
            Ten thousand films in the catalogue. One list for you.
          </h2>
          <div className="grid statement__foot">
            <p className="span-5 t-lead muted">
              The catalogue comes from TMDB, with posters, plots, cast and crew for each title. Ratings come from the
              MovieLens 32M dataset.
            </p>
            <div className="span-6 start-7 statement__wall" aria-hidden="true">
              {shelf.slice(0, 6).map((m) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={m.movie_id} src={tmdb(m.poster_path, "w185")} alt="" width={185} height={278} loading="lazy" />
              ))}
              {shelf.length === 0 && Array.from({ length: 6 }).map((_, i) => <span key={i} className="skeleton" />)}
            </div>
          </div>
        </div>
      </section>

      {/* 5 · TASTE BUILDER: split text left, the builder as UI right */}
      <section className="section" id="taste" aria-labelledby="taste-h">
        <div className="wrap">
          <div className="grid split">
            <div className="span-5 stack-6">
              <h2 id="taste-h">The Taste Builder tells Irfan what you like</h2>
              <p className="t-lead">
                Pick the languages you watch in, the genres you return to and the directors and actors you follow.
                Rate the films you have seen. Your picks change the moment you save.
              </p>
              <ul className="facts">
                <li>Languages, including the ones you watch dubbed</li>
                <li>Search any director or actor by name</li>
                <li>Rate films from half a star to five</li>
              </ul>
              <p><a className="link" href={MAIN_HREF}>Start your profile</a></p>
            </div>
            <div className="frame frame--split span-6 start-7 tb-frame">
              <div className="ui tb" role="img" aria-label="The Taste Builder: chosen languages and genres, two directors, and films rated with stars">
                <div className="tb__row" aria-hidden="true">
                  <p className="tb__k">Languages</p>
                  <p className="tb__chips"><span className="on">Hindi</span><span className="on">Telugu</span><span>Tamil</span><span className="on">English</span><span>Korean</span></p>
                </div>
                <div className="tb__row" aria-hidden="true">
                  <p className="tb__k">Genres</p>
                  <p className="tb__chips"><span className="on">Drama</span><span className="on">Action</span><span>Comedy</span><span className="on">Thriller</span><span>Romance</span><span>Horror</span></p>
                </div>
                <div className="tb__row" aria-hidden="true">
                  <p className="tb__k">Directors you follow</p>
                  <p className="tb__people"><span>S. S. Rajamouli</span><span>Mani Ratnam</span><span className="tb__add">Search a name</span></p>
                </div>
                <div className="tb__row" aria-hidden="true">
                  <p className="tb__k">Films you have seen</p>
                  <div className="tb__rated">
                    {shelf.slice(6, 9).map((m, i) => (
                      <span key={m.movie_id}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={tmdb(m.poster_path, "w92")} alt="" width={30} height={45} loading="lazy" />
                        <b>{m.title}</b>
                        <i>{["★★★★½", "★★★★", "★★★½"][i]}</i>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6 · QUESTIONS */}
      <section className="section" id="questions" aria-labelledby="questions-h">
        <div className="wrap">
          <div className="grid split">
            <div className="span-5 stack-4">
              <h2 id="questions-h">Questions about Irfan</h2>
              <p className="t-lead muted">How the picks work, where the films come from, and what an account keeps.</p>
              <div className="q-wall" aria-hidden="true">
                {shelf.slice(3, 6).map((m) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={m.movie_id} src={tmdb(m.poster_path, "w185")} alt="" width={185} height={278} loading="lazy" />
                ))}
                {shelf.length === 0 && Array.from({ length: 3 }).map((_, i) => <span key={i} className="skeleton" />)}
              </div>
            </div>
            <div className="faq span-6 start-7">
              <details open>
                <summary>Do I need an account to use it?</summary>
                <p>No. Browse, search and filters work without one; an account adds your own ranked shelf.</p>
              </details>
              <details open>
                <summary>How many films can it pick from?</summary>
                <p>About 10,000 titles from TMDB, in many languages and decades.</p>
              </details>
              <details open>
                <summary>Why does a film show up in my picks?</summary>
                <p>Viewers who rate like you liked it, its plot is close to films you rated well, or it fits your genres.</p>
              </details>
              <details open>
                <summary>What does my account store?</summary>
                <p>Your username, email, your ratings and the languages, genres and people you chose.</p>
              </details>
              <details open>
                <summary>Can I see films in my own language?</summary>
                <p>Yes. Choose them in the Taste Builder, or pick one in the filters on Browse.</p>
              </details>
            </div>
          </div>
        </div>
      </section>

    </>
  );
}
