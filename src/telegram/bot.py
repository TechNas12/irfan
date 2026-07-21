import os
import json
import logging
from datetime import datetime
from pathlib import Path
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, InputMediaPhoto
from telegram.ext import Application, CommandHandler, CallbackQueryHandler, ContextTypes
from src.models import SessionLocal
from src.models.user import User
from src.models.telegram import TelegramLink
from src.models.movie import Movie
from src.models.preference import UserPreference, UserWatchedMovie, UserFavouritePerson

# ─── File-based logger (logs/telegram_bot.log) ────────────────────────────────
LOGS_DIR = Path(__file__).resolve().parent.parent.parent / "logs"
LOGS_DIR.mkdir(exist_ok=True)

logger = logging.getLogger("telegram_bot")
logger.setLevel(logging.DEBUG)

_file_handler = logging.FileHandler(LOGS_DIR / "telegram_bot.log", encoding="utf-8")
_file_handler.setLevel(logging.DEBUG)
_file_handler.setFormatter(logging.Formatter(
    "%(asctime)s | %(levelname)-8s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
))

_console_handler = logging.StreamHandler()
_console_handler.setLevel(logging.INFO)
_console_handler.setFormatter(logging.Formatter(
    "%(asctime)s | [TG] %(levelname)-8s | %(message)s",
    datefmt="%H:%M:%S"
))

logger.addHandler(_file_handler)
logger.addHandler(_console_handler)


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    args = context.args
    chat_id = str(update.effective_chat.id)

    if not args:
        await update.message.reply_text(
            "Welcome to Irfan Movie Recommender! "
            "Please connect your account via the website first."
        )
        return

    token = args[0]

    db = SessionLocal()
    try:
        link = db.query(TelegramLink).filter(TelegramLink.token == token).first()
        if not link:
            await update.message.reply_text(
                "Invalid or expired connection link. Please generate a new one from your profile."
            )
            return

        if link.expires_at < datetime.utcnow():
            db.delete(link)
            db.commit()
            await update.message.reply_text(
                "This connection link has expired. Please generate a new one from your profile."
            )
            return

        user = db.query(User).filter(User.id == link.user_id).first()
        if not user:
            await update.message.reply_text("User not found.")
            return

        user.telegram_chat_id = chat_id
        db.delete(link)
        db.commit()

        await update.message.reply_text(
            f"Welcome, {user.username}! 🎬 Your Telegram is now linked to your Irfan account."
        )

    except Exception as e:
        logger.error(f"Error in start command: {e}")
        db.rollback()
        await update.message.reply_text("An error occurred while linking your account.")
    finally:
        db.close()


async def trending(update: Update, context: ContextTypes.DEFAULT_TYPE):
    db = SessionLocal()
    try:
        movies = db.query(Movie).order_by(Movie.popularity.desc()).limit(10).all()
        
        if not movies:
            await update.message.reply_text("No trending movies found right now.")
            return

        web_url = os.getenv("WEB_APP_URL", "http://localhost:3000")
        
        message_lines = ["🔥 *Top 10 Trending Movies*\n"]
        
        for i, m in enumerate(movies, 1):
            year = m.release_date[:4] if m.release_date else "Unknown"
            score = f"{m.vote_average:.1f}" if m.vote_average else "N/A"
            link = f"{web_url}/movie/{m.id}"
            
            message_lines.append(f"{i}. *{m.title}* ({year}) ⭐ {score}")
            message_lines.append(f"   → {link}\n")
            
        await update.message.reply_text("\n".join(message_lines), parse_mode="Markdown")
        
    except Exception as e:
        logger.error(f"Error in trending command: {e}")
        await update.message.reply_text("Failed to fetch trending movies.")
    finally:
        db.close()


from src.api.enricher import enrich_movie_cards

_application: Application | None = None
_recommender = None
_carousel_cache: dict[str, list] = {}

def _get_carousel_keyboard(page: int, total: int) -> InlineKeyboardMarkup:
    buttons = []
    if page > 0:
        buttons.append(InlineKeyboardButton("⬅️ Prev", callback_data=f"carousel:{page-1}"))
    buttons.append(InlineKeyboardButton(f"{page+1} / {total}", callback_data="carousel:noop"))
    if page < total - 1:
        buttons.append(InlineKeyboardButton("Next ➡️", callback_data=f"carousel:{page+1}"))
    return InlineKeyboardMarkup([buttons])

def _format_movie_caption(m, web_url: str) -> str:
    year   = m.year if m.year else "Unknown"
    score  = f"{m.vote_average:.1f}" if m.vote_average else "N/A"
    link   = f"{web_url}/movie/{m.id}"
    overview = (m.overview[:200] + "...") if m.overview and len(m.overview) > 200 else (m.overview or "")
    return f"*{m.title}* ({year}) ⭐ {score}\n\n{overview}\n\n→ [View Details]({link})"


async def carousel_callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()

    data = query.data
    if data == "carousel:noop":
        return

    chat_id = str(update.effective_chat.id)
    if chat_id not in _carousel_cache:
        await query.edit_message_caption("Session expired. Please run /discover again.")
        return

    page = int(data.split(":")[1])
    movies = _carousel_cache[chat_id]
    if page < 0 or page >= len(movies):
        return

    m = movies[page]
    web_url = os.getenv("WEB_APP_URL", "http://localhost:3000")
    caption = _format_movie_caption(m, web_url)
    keyboard = _get_carousel_keyboard(page, len(movies))

    poster_url = f"https://image.tmdb.org/t/p/w500{m.poster_path}" if m.poster_path else "https://via.placeholder.com/500x750?text=No+Poster"
    media = InputMediaPhoto(media=poster_url, caption=caption, parse_mode="Markdown")
    
    try:
        await query.edit_message_media(media=media, reply_markup=keyboard)
    except Exception as e:
        logger.warning(f"Failed to edit media for movie_id={m.id}: {e}")

async def discover(update: Update, context: ContextTypes.DEFAULT_TYPE):
    chat_id = str(update.effective_chat.id)
    logger.info(f"[/discover] called by chat_id={chat_id}")
    db = SessionLocal()

    try:
        user = db.query(User).filter(User.telegram_chat_id == chat_id).first()
        if not user:
            logger.warning(f"[/discover] No linked user for chat_id={chat_id}")
            await update.message.reply_text("Please connect your account via the website first to get personalized recommendations.")
            return

        logger.info(f"[/discover] User found: id={user.id} username={user.username}")

        if not _recommender:
            logger.error("[/discover] Recommender not loaded!")
            await update.message.reply_text("The recommendation engine is currently warming up. Please try again in a moment.")
            return

        await update.message.reply_text("🤖 *Irfan Bot:* Analyzing your taste profile... Give me a second!", parse_mode="Markdown")

        # ── Inline preference loading (can't use FastAPI Depends outside request context) ──
        pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
        preferred_languages = json.loads(pref.preferred_languages) if pref and pref.preferred_languages else []
        dubbed_languages    = json.loads(pref.dubbed_languages)    if pref and pref.dubbed_languages    else []
        preferred_genres    = json.loads(pref.preferred_genres)    if pref and pref.preferred_genres    else []

        watched_rows = db.query(UserWatchedMovie).filter(UserWatchedMovie.user_id == user.id).all()
        watched_movies_with_ratings = [{"movie_id": wm.movie_id, "rating": wm.rating} for wm in watched_rows]

        fav_rows = db.query(UserFavouritePerson).filter(UserFavouritePerson.user_id == user.id).all()
        favourite_people_ids = [fp.person_id for fp in fav_rows]

        logger.info(
            f"[/discover] Prefs: {len(watched_movies_with_ratings)} watched, "
            f"{len(favourite_people_ids)} fav people, "
            f"genres={preferred_genres}, langs={preferred_languages}"
        )

        filters = {
            "native_languages": preferred_languages,
            "dubbed_languages": dubbed_languages,
            "genres": preferred_genres,
        }

        raw_results = _recommender.recommend_for_user(
            watched_movies_with_ratings=watched_movies_with_ratings,
            filters=filters,
            favourite_people_ids=favourite_people_ids,
            n=8
        )

        logger.info(f"[/discover] raw_results count={len(raw_results) if raw_results else 0}")

        if not raw_results:
            await update.message.reply_text("I couldn't find any perfect matches right now. Try adding more movies to your watched list!")
            return

        movie_cards = enrich_movie_cards(raw_results)
        if not movie_cards:
            await update.message.reply_text("Failed to load movie details.")
            return

        _carousel_cache[chat_id] = movie_cards
        web_url = os.getenv("WEB_APP_URL", "http://localhost:3000")

        # Send the first movie
        m = movie_cards[0]
        caption = _format_movie_caption(m, web_url)
        keyboard = _get_carousel_keyboard(0, len(movie_cards))
        
        poster_url = f"https://image.tmdb.org/t/p/w500{m.poster_path}" if m.poster_path else "https://via.placeholder.com/500x750?text=No+Poster"
        
        try:
            await update.message.reply_photo(photo=poster_url, caption=caption, parse_mode="Markdown", reply_markup=keyboard)
        except Exception as e:
            logger.warning(f"[/discover] First poster failed: {e}")
            await update.message.reply_text(caption, parse_mode="Markdown", reply_markup=keyboard)

    except Exception as e:
        import traceback
        logger.error(f"[/discover] UNHANDLED EXCEPTION:\n{traceback.format_exc()}")
        await update.message.reply_text("Sorry, something went wrong while fetching your recommendations.")
    finally:
        db.close()


async def error_handler(update: object, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Log all errors from the Telegram bot directly to the terminal."""
    logger.error("Exception while handling an update:", exc_info=context.error)


async def start_bot(recommender=None):
    """Start the Telegram bot inside the running asyncio loop (non-blocking)."""
    global _application
    global _recommender
    
    _recommender = recommender

    token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not token or token.startswith("<"):
        logger.warning("TELEGRAM_BOT_TOKEN is not configured – Telegram bot disabled.")
        return

    _application = Application.builder().token(token).build()
    _application.add_handler(CommandHandler("start", start))
    _application.add_handler(CommandHandler("trending", trending))
    _application.add_handler(CommandHandler("discover", discover))
    _application.add_handler(CallbackQueryHandler(carousel_callback, pattern="^carousel:"))
    _application.add_error_handler(error_handler)

    await _application.initialize()
    await _application.start()
    await _application.updater.start_polling(allowed_updates=Update.ALL_TYPES)
    logger.info("Telegram bot started (polling inside FastAPI process).")


async def stop_bot():
    """Gracefully shut down the Telegram bot."""
    global _application
    if _application is None:
        return

    logger.info("Stopping Telegram bot...")
    await _application.updater.stop()
    await _application.stop()
    await _application.shutdown()
    _application = None
