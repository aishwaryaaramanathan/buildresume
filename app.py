"""
app.py — Flask application factory + auth blueprint
"""
import os
from flask import Flask
from flask_login import LoginManager

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from config import get_config
from models import db, User


# ── App Factory ───────────────────────────────────────────────────────────────
def create_app():
    app = Flask(__name__)
    app.config.from_object(get_config())

    # Ensure upload folder exists
    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    # Init extensions
    db.init_app(app)

    login_manager = LoginManager()
    login_manager.init_app(app)
    login_manager.login_view = "auth.login"
    login_manager.login_message = "Please log in to access your resumes."
    login_manager.login_message_category = "info"

    @login_manager.user_loader
    def load_user(user_id):
        return User.query.get(int(user_id))

    # Register blueprints
    from routes.auth    import auth_bp
    from routes.resume  import resume_bp
    from routes.api     import api_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(resume_bp)
    app.register_blueprint(api_bp, url_prefix="/api")

    # Create tables if they don't exist
    with app.app_context():
        db.create_all()

    return app


if __name__ == "__main__":
    application = create_app()
    application.run(debug=True, host="0.0.0.0", port=5000)
