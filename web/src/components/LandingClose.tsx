/* The landing page's closing screen: close-word, then footer-dark. Rendered after <main> by AppFooter on "/". */
export default function LandingClose() {
  return (
  <footer className="footer closing footer--dark ground-inverse" id="contact" aria-labelledby="close-h">
    <div className="wrap">
      <div className="closing__cta close--word">
        <div className="section-head--split">
          <div>
            <h2 id="close-h">Your next film, picked for you</h2>
            <p className="t-lead">Free. Rate five films and your shelf is ready.</p>
          </div>
          <a className="btn btn--primary" href="/auth?tab=register">Build your taste profile</a>
        </div>
        <p className="close__word" aria-hidden="true">Irfan</p>
      </div>
      <div className="closing__links">
        <div className="grid">
          <div className="span-4 stack-4">
            <a className="nav__logo" href="#top"><span className="mark" data-mark="arc" aria-hidden="true"></span>Irfan</a>
            <p className="footer__lede">Film picks from ratings and stories.</p>
          </div>
          <div className="span-2 footer__col"><h3>Browse</h3><ul><li><a href="/browse">All shelves</a></li><li><a href="/browse#discover">Filters</a></li></ul></div>
          <div className="span-2 footer__col"><h3>Method</h3><ul><li><a href="#method">How picks work</a></li><li><a href="#catalogue">Catalogue</a></li></ul></div>
          <div className="span-2 footer__col"><h3>Taste</h3><ul><li><a href="#taste">Taste Builder</a></li><li><a href="/auth?tab=login">Sign in</a></li></ul></div>
          <div className="span-2 footer__col"><h3>Help</h3><ul><li><a href="#questions">Questions</a></li><li><a href="/profile">Profile</a></li></ul></div>
        </div>
        <div className="footer__legal">
          <span>&copy; {new Date().getFullYear()} Irfan</span>
          <div className="socials"></div>
          <span className="credits">Posters and film data from TMDB · Ratings from MovieLens</span>
        </div>
      </div>
    </div>
  </footer>
  );
}
