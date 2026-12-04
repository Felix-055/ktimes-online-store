from flask import Flask, render_template


app = Flask(__name__)


NAV_CATEGORIES = [
    ("Women", "index"),
    ("Men", "index"),
    ("Jackets", "jackets"),
    ("Accessories", "accessories"),
    ("Cybersecurity", "cybersecurity"),
    ("Judge Suits", "judge_suits"),
]


@app.context_processor
def inject_navigation():
    return {"nav_categories": NAV_CATEGORIES}


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/jackets")
def jackets():
    return render_template("jackets.html")


@app.route("/accessories")
def accessories():
    return render_template("accessories.html")


@app.route("/cybersecurity")
def cybersecurity():
    return render_template("cybersecurity.html")


@app.route("/judge-suits")
def judge_suits():
    return render_template("judge_suits.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5501, debug=True)
