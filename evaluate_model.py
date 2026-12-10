"""Evaluate the offline LSTM on the official held-out FD001 test set."""
import csv
import numpy as np
import joblib
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from baseline import load_rows, engines, window
from config import DATA_DIR, OUTPUT_DIR, MODEL_PATH

def predict_test():
    from tensorflow.keras.models import load_model
    scaler = joblib.load(OUTPUT_DIR/"scaler.joblib")
    model = load_model(MODEL_PATH,compile=False)
    groups = list(engines(load_rows(DATA_DIR/"test_FD001.txt")))
    ids = np.array([i for i,_ in groups])
    X = np.array([scaler.transform(window(g[:,5:])) for _,g in groups])
    pred = np.maximum(0,model.predict(X,verbose=0).reshape(-1))
    return ids,pred

def main():
    ids,pred = predict_test()
    truth = np.loadtxt(DATA_DIR/"RUL_FD001.txt",ndmin=1)[ids-1]
    d = pred-truth
    score = np.expm1(np.where(d<0,-d/13,d/10)).sum()
    print({"rmse":float(np.sqrt(mean_squared_error(truth,pred))),
           "mae":float(mean_absolute_error(truth,pred)),
           "r2":float(r2_score(truth,pred)),"nasa_score":float(score)})
    with (OUTPUT_DIR/"predictions.csv").open("w",newline="") as f:
        w=csv.writer(f)
        w.writerow(["engine_id","actual_rul","predicted_rul"])
        w.writerows(zip(ids,truth,pred))

if __name__=="__main__":
    main()
