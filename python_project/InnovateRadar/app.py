"""Streamlit Web Interface & Admin Dashboard for InnovateRadar AI."""

from __future__ import annotations

import streamlit as st
import streamlit.components.v1 as components
import pandas as pd

from agents import check_ollama_available
from config import SUPPORTED_INDUSTRIES, settings
from crew import run_pipeline
from database import Database
from email_service import EmailService
from newsletter import generate_newsletter_digest
from utils.helpers import is_valid_email, is_valid_http_url

st.set_page_config(page_title="InnovateRadar AI", layout="wide")
db = Database()

# Handle double opt-in verification or unsubscribe links via query params
params = st.query_params
if "verify" in params:
    ok = db.verify_subscriber(str(params["verify"]))
    st.success("Email verified! You are now subscribed to InnovateRadar AI.") if ok else st.error("Invalid or expired verification link.")
if "unsubscribe" in params:
    ok = db.unsubscribe_by_token(str(params["unsubscribe"]))
    st.info("You have been unsubscribed from InnovateRadar AI.") if ok else st.warning("Unsubscribe token not found.")

st.sidebar.title("InnovateRadar AI")
page = st.sidebar.radio(
    "Navigation",
    [
        "Dashboard",
        "Innovation Explorer",
        "Subscriber Management",
        "Newsletter Management",
        "Source Management",
        "Settings",
    ],
)

industry_map = {i["slug"]: i["name"] for i in SUPPORTED_INDUSTRIES}

if page == "Dashboard":
    st.title("Intelligence Overview")
    stats = db.get_dashboard_stats()
    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("Total Subscribers", stats["total_subscribers"])
    c2.metric("Active Verified", stats["active_subscribers"])
    c3.metric("Articles Collected", stats["articles_collected"])
    c4.metric("Innovations Ranked", stats["innovations_identified"])
    c5.metric("Emails Sent", stats["newsletters_sent"])

    col_a, col_b = st.columns([2, 1])
    with col_a:
        st.subheader("Latest Execution")
        latest = stats["latest_run"]
        if latest:
            st.write(f"Status: **{latest['status']}** | Started: {latest['started_at']}")
            st.caption(latest.get("details") or "")
        else:
            st.info("No pipeline runs recorded yet. Run a demo or live discovery cycle below.")
    with col_b:
        st.subheader("Run Pipeline")
        use_demo = st.checkbox("Use demo articles", value=settings.demo_mode)
        if st.button("Run Discovery & Analysis", type="primary"):
            with st.spinner("Running InnovateRadar AI pipeline..."):
                result = run_pipeline(db, demo_mode=use_demo, send_emails=False)
            st.success(f"Completed: {result}")
            st.rerun()

elif page == "Innovation Explorer":
    st.title("Innovation Explorer")
    f1, f2, f3 = st.columns([2, 1, 1])
    search = f1.text_input("Search title, summary, or source")
    industry_filter = f2.selectbox("Industry", ["all"] + list(industry_map.keys()), format_func=lambda k: "All Industries" if k == "all" else industry_map[k])
    min_score = f3.slider("Minimum Score", 1.0, 10.0, 1.0, 0.5)

    items = db.get_innovations(industry_slug=industry_filter, min_score=min_score, search=search)
    st.write(f"Showing **{len(items)}** innovations")
    for item in items:
        with st.expander(f"[{item['innovation_score']:.1f}/10] {item['title']} — {item['maturity_stage'].title()}"):
            st.write(f"**Industry:** {item.get('industry_name') or item['industry_slug']} | **Source:** {item['source_name']} | **Date:** {(item.get('published_at') or '')[:10]}")
            st.write(item["summary"])
            st.markdown(f"**Impact:** {item.get('industry_impact', '')}")
            st.markdown(f"**Applications:** {item.get('applications', '')}")
            st.markdown(
                f"Scores — Novelty: `{item['score_novelty']}` · Significance: `{item['score_significance']}` · "
                f"Impact: `{item['score_impact']}` · Applicability: `{item['score_applicability']}` · Recency: `{item['score_recency']}`"
            )
            st.link_button("Read Original Article", item["source_url"])

elif page == "Subscriber Management":
    st.title("Subscriber Management")
    with st.form("subscribe_form"):
        st.subheader("Public Subscription Form")
        name = st.text_input("Full Name")
        email = st.text_input("Email Address")
        selected = st.multiselect("Industries", list(industry_map.keys()), default=["ai-robotics", "energy-renewables"], format_func=lambda k: industry_map[k])
        auto_verify = st.checkbox("Mark verified immediately (admin convenience)")
        if st.form_submit_button("Subscribe"):
            if not name.strip() or not is_valid_email(email):
                st.error("Please enter a valid name and email address.")
            elif not selected:
                st.error("Select at least one industry.")
            else:
                try:
                    rec = db.add_subscriber(name, email, selected, verified=auto_verify)
                    if auto_verify:
                        st.success("Subscriber added and marked active.")
                    else:
                        st.info(f"Verification link (demo): {settings.app_base_url}/?verify={rec['verification_token']}")
                except Exception as exc:
                    st.error(f"Could not add subscriber (email may already exist): {exc}")

    subs = db.get_subscribers()
    if subs:
        st.dataframe(pd.DataFrame([
            {
                "ID": s["id"],
                "Name": s["name"],
                "Email": s["email"],
                "Status": s["status"],
                "Verified": bool(s["is_verified"]),
                "Industries": ", ".join(s["selected_industries"]),
                "Joined": s["subscription_date"][:10],
            }
            for s in subs
        ]), use_container_width=True)
        c1, c2 = st.columns(2)
        target_id = c1.number_input("Subscriber ID", min_value=1, step=1)
        new_status = c2.selectbox("New Status", ["active", "inactive", "unsubscribed"])
        if st.button("Update Status"):
            db.update_subscriber_status(int(target_id), new_status)
            st.success("Status updated.")
            st.rerun()

elif page == "Newsletter Management":
    st.title("Newsletter Management")
    scope = st.selectbox("Industry Scope", ["all"] + list(industry_map.keys()), format_func=lambda k: "All Industries" if k == "all" else industry_map[k])
    if st.button("Generate Newsletter Draft"):
        items = db.get_innovations(industry_slug=scope, min_score=settings.min_innovation_score, limit=settings.top_innovations_count)
        if not items:
            st.warning("No innovations match this filter yet. Run the pipeline first.")
        else:
            draft = generate_newsletter_digest(db, items, industry_scope=scope)
            st.success(f"Generated: {draft['title']}")

    newsletters = db.get_newsletters()
    if newsletters:
        selected_nl = st.selectbox("Preview Issue", newsletters, format_func=lambda n: f"#{n['id']} — {n['title']}")
        components.html(selected_nl["html_content"], height=640, scrolling=True)

        test_to = st.text_input("Send Test Email To")
        col1, col2 = st.columns(2)
        if col1.button("Send Test Email"):
            res, err = EmailService(db).send_single_email(test_to, selected_nl["title"], selected_nl["html_content"], selected_nl["id"])
            st.success("Dispatched (or simulated if live email is disabled).") if res else st.error(err)
        if col2.button("Send to Verified Subscribers"):
            summary = EmailService(db).send_newsletter_to_eligible_subscribers(selected_nl["id"])
            st.write(summary)

    st.subheader("Delivery History")
    logs = db.get_email_logs()
    if logs:
        st.dataframe(pd.DataFrame(logs), use_container_width=True)

elif page == "Source Management":
    st.title("Source Management")
    with st.form("add_source"):
        name = st.text_input("Source Name")
        url = st.text_input("RSS Feed URL")
        ind = st.selectbox("Assigned Industry", list(industry_map.keys()), format_func=lambda k: industry_map[k])
        if st.form_submit_button("Add RSS Source"):
            if name.strip() and is_valid_http_url(url):
                try:
                    db.add_source(name, url, ind, "rss")
                    st.success("RSS source added.")
                    st.rerun()
                except Exception as exc:
                    st.error(f"Could not add source: {exc}")
            else:
                st.error("Provide a valid name and http/https URL.")

    for src in db.get_sources():
        c1, c2, c3 = st.columns([4, 2, 1])
        c1.write(f"**{src['name']}** — `{src['url']}`")
        c2.caption(f"{src['industry_slug']} | Err: {src['last_error'] or 'None'}")
        toggled = c3.checkbox("Enabled", value=bool(src["is_enabled"]), key=f"src_{src['id']}")
        if toggled != bool(src["is_enabled"]):
            db.toggle_source(src["id"], toggled)
            st.rerun()

elif page == "Settings":
    st.title("Configuration Status")
    st.write(f"- **Demo Mode:** `{settings.demo_mode}`")
    st.write(f"- **Ollama Endpoint:** `{settings.ollama_base_url}` (Reachable: `{check_ollama_available()}`)")
    st.write(f"- **Ollama Model:** `{settings.ollama_model}`")
    st.write(f"- **SMTP Configured:** `{settings.smtp_configured}`")
    st.write(f"- **Live Email Enabled:** `{settings.live_email_enabled}`")
    st.write(f"- **Frequency:** `{settings.newsletter_frequency}` at `{settings.schedule_hour:02d}:{settings.schedule_minute:02d}`")
    st.write(f"- **Max Articles / Industry:** `{settings.max_articles_per_industry}`")
    st.write(f"- **Min Innovation Score:** `{settings.min_innovation_score}`")
    st.info("To change persistent settings, edit your local `.env` file and restart Streamlit or the scheduler.")
