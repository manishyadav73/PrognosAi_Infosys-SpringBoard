"""Generate engine-disjoint training and validation sequences."""
import numpy as np
import joblib
from sklearn.preprocessing import MinMaxScaler
from baseline import load_rows, engines, WINDOW
from config import DATA_DIR, OUTPUT_DIR

def sequences(groups, scaler):
    X, y = [], []
    for _, rows in groups:
        sensors = scaler.transform(rows[:, 5:])
        for end in range(WINDOW, len(rows)+1):
            X.append(sensors[end-WINDOW:end])
            y.append(rows[-1,1]-rows[end-1,1])
    return np.asarray(X,dtype=np.float32), np.asarray(y,dtype=np.float32)

def main():
    groups = list(engines(load_rows(DATA_DIR / "train_FD001.txt")))
    rng = np.random.default_rng(42)
    ids = rng.permutation(len(groups))
    cut = int(len(ids)*.8)
    train = [groups[i] for i in ids[:cut]]
    val = [groups[i] for i in ids[cut:]]
    scaler = MinMaxScaler().fit(np.concatenate([g[:,5:] for _,g in train]))
    OUTPUT_DIR.mkdir(parents=True,exist_ok=True)
    joblib.dump(scaler,OUTPUT_DIR/"scaler.joblib")
    for suffix,group in [("train",train),("val",val)]:
        X,y = sequences(group,scaler)
        np.save(OUTPUT_DIR/f"X_{suffix}.npy",X)
        np.save(OUTPUT_DIR/f"y_{suffix}.npy",y)
        print(suffix,X.shape,y.shape)

if __name__=="__main__":
    main()
