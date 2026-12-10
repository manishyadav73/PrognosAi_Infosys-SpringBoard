from evaluate_model import predict_test

if __name__=="__main__":
    ids,pred=predict_test()
    for i,p in zip(ids[:10],pred[:10]):
        print(f"Engine {i}: {p:.2f} cycles")
