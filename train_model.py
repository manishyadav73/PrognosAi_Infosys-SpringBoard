"""Optional offline LSTM training."""
import numpy as np
from config import OUTPUT_DIR, MODEL_PATH

def main():
    import tensorflow as tf
    from tensorflow.keras import Sequential, Input
    from tensorflow.keras.layers import LSTM, Dense, Dropout
    tf.keras.utils.set_random_seed(42)
    X,y,Xv,yv = [np.load(OUTPUT_DIR / f"{n}.npy") for n in ("X_train","y_train","X_val","y_val")]
    model = Sequential([Input(shape=(30,21)), LSTM(64,return_sequences=True), Dropout(.2),
                        LSTM(32),Dropout(.2),Dense(1)])
    model.compile(optimizer="adam",loss="mse")
    model.fit(X,y,epochs=30,batch_size=32,validation_data=(Xv,yv),
              callbacks=[tf.keras.callbacks.EarlyStopping(patience=5,restore_best_weights=True)])
    model.save(MODEL_PATH)

if __name__=="__main__":
    main()
