"""Optional Streamlit view of held-out LSTM predictions."""
from config import OUTPUT_DIR

def main():
    import streamlit as st
    import pandas as pd
    st.set_page_config(page_title="PrognosAI | LSTM research",layout="wide")
    st.title("PrognosAI — Offline LSTM evaluation")
    path=OUTPUT_DIR/"predictions.csv"
    if not path.exists():
        st.info("Run python evaluate_model.py after training the LSTM.")
        return
    df=pd.read_csv(path)
    st.line_chart(df.set_index("engine_id")[["actual_rul","predicted_rul"]])
    st.dataframe(df)

if __name__=="__main__":
    main()
