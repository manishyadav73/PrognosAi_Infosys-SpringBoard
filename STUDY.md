# PrognosAI samjho aur interview mein samjhao

## Pehle demo mein kya dikhana hai

Fleet se **Engine 093** kholo. Cycle **244** par model ka estimate **49.78 cycles** hai. NASA ka final answer **85 cycles** hai. Matlab model ne is engine ki remaining life **35.22 cycles kam** estimate ki. Interviewer ko pehle ye case dikhao. Phir replay ko peeche le jao aur samjhao ki us waqt model ko kaunsi readings mili thi.

## Data se screen tak

1. **Dataset padho.** FD001 file ki ek row ek engine ka ek observed cycle hai. Pehle engine ID, cycle aur teen operating settings aate hain. Uske baad 21 raw sensor readings aati hain. Model sirf 21 readings leta hai. ID grouping ke liye aur cycle ordering ke liye use hota hai.
2. **Training label banao.** Training engine ko failure tak observe kiya gaya hai. Agar uski last cycle 180 hai aur current cycle 150 hai, to training example ka actual RUL 30 hai. Ye arithmetic example hai. Shipped model training label ko maximum 125 tak rakhta hai. Evaluation actual uncapped RUL par hota hai.
3. **Window banao.** Ek hi engine ki consecutive 30 readings lo. Training mein window end ko 5 cycles aage badhate hain. Test replay mein har eligible cycle score hoti hai. Chhoti history ka first row left side repeat karke ek final prediction milti hai.
4. **126 features nikalo.** Har sensor ke liye last reading, mean, population standard deviation, endpoint slope, last-five mean aur last-ten mean minus first-ten mean nikalte hain. Slope ka denominator 29 hai kyunki 30 observations ke beech 29 intervals hote hain. Drift aur noise ka signal ek saath dekhne ke liye ye summaries rakhi hain.
5. **Model select karo.** Training engines ko paanch folds mein baanta. Har validation engine par teen alag observed prefixes use kiye. Dono metrics improve hue tab candidate select hua. Final fit ne saare training engines use kiye. Official test labels model choose karne mein use nahi hue.
6. **Build mein replay nikalo.** Har test engine ke observed prefix ka sensor window lekar model se estimate milta hai. Fleet summary aur per-engine history alag serve hoti hain. Slider move karne par browser existing readings aur predictions use karta hai. Naya CSV upload actual server inference chalata hai.
7. **Output padho.** Gauge ka upper end selected engine ke replay ki maximum prediction hai. Yeh failure probability nahi batata. Scatter mein diagonal par prediction aur actual equal hain. Uske upar overestimate aur neeche underestimate hai.

## File kholne ka order

| File | Kya trace karna hai |
| --- | --- |
| `download_data.py` | Archive retrieve, checksum verify aur teen FD001 files extract |
| `baseline.py` | Sorting, raw window, feature extraction, training aur replay export |
| `validate_model.py` | Engine-level folds aur purane/naye model ki fair comparison |
| `api.py` | Model cache, JSON validation, fleet summary aur per-engine history |
| `static/bay.js`, `static/charts.js` | Engine selection se slider, gauge, crosshair aur feature values tak |
| `static/fleet.js`, `static/csv.js` | Risk sorting, keyboard selection aur CSV ke row/column errors |
| `tests/`, `render.yaml` | API contract, short-history behaviour aur deploy build |

## 25 interview questions aur seedhe answers

1. **Project kis sawal ka jawab deta hai?** Observed sensor history dekhkar estimate karta hai ki simulated turbofan kitne aur cycles chalega. Iska output ek continuous number hai, isliye ye regression hai.
2. **Training aur test trajectory mein kya farq hai?** Training trajectory failure tak jaati hai. Test trajectory beech mein rukti hai. NASA alag file mein batata hai ki last observed cycle ke baad kitne cycles bache the.
3. **Engine ID model ko kyon nahi dete?** ID ek identifier hai. Usse machine ki physical health ka meaningful numeric scale nahi milta. ID ka kaam rows ko sahi engine mein group karna hai.
4. **Ek reading ki jagah 30 kyon?** Ek snapshot instantaneous condition batata hai. Window se recent level, variation aur trend nikalte hain. 30 is project ka design choice hai. Dusre window sizes ko alag validation chahiye.
5. **Stride 5 aur replay stride 1 ka reason?** Training mein overlapping windows ka compute kam hota hai. Replay mein har cycle dikhana hai, isliye har eligible endpoint score karte hain.
6. **Padding kahan hoti hai?** Agar poora observed engine 30 cycles se chhota hai to first observed reading ko left side repeat karte hain. Isse expected shape milti hai. Missing history ka actual signal phir bhi unknown hai.
7. **Slope aur standard deviation ka matlab?** Slope last minus first reading divided by 29 hai. Ye endpoint-based change hai. Standard deviation window ke mean ke around spread maapta hai. Endpoint noise slope ko affect kar sakta hai.
8. **Naye features kaunsi information dete hain?** Last-five mean recent level ko smooth karta hai. Last-ten aur first-ten means ka difference recent shift dikhata hai. Dono features aur cap ko ek saath test kiya, isliye kisi ek ko saara credit nahi de sakte.
9. **125 ka cap kyon try kiya?** Early life mein healthy sensor patterns kaafi similar ho sakte hain, chahe actual RUL alag ho. Cap un high targets ke differences ko training mein kam weight deta hai. Tradeoff ye hai ki early-life estimates compress ho sakte hain.
10. **Histogram gradient boosting kaise kaam karta hai?** Numeric inputs ko bins mein group karke trees fit hote hain. Har naya tree current prediction ki loss ko kam karne wali correction seekhta hai. Is model mein 150 fitted boosting stages hain.
11. **Web demo LSTM kyon nahi chalata?** Fixed-size features aur scikit-learn model se CPU par training aur inference simple rehte hain. LSTM ki training aur evaluation scripts alag offline path mein hain. Dono ke metrics ko mix karna galat hoga.
12. **Random window split mein leakage kaise hoti hai?** Ek hi engine ki do adjacent windows mein bahut saari readings common hoti hain. Agar ek train aur doosri validation mein ho, validation artificially easy ho sakti hai. Yahan poore engine ko ek hi fold milta hai.
13. **Candidate ko kaise select kiya?** Five-fold training-only comparison mein 100 engines ne total 300 cutoffs diye. Original RMSE/MAE 29.78/21.00 the. Candidate ke 25.41/16.23 aaye. Dono improve hue, phir final test evaluate kiya.
14. **Validation aur test errors alag kyon hain?** Validation prefixes usable lifetime ke teen chosen fractions par hain. Official test mein har engine ka ek NASA cutoff hai. In dono protocols ki RUL distribution alag ho sakti hai.
15. **MAE 10.22 ka exact interpretation?** Official 100 test endpoints par absolute error ka average 10.22 cycles hai. Kisi ek engine ko ±10.22 cycles ki guarantee nahi milti.
16. **RMSE 13.41 MAE se bada kyon hai?** RMSE error square karta hai aur phir mean ka square root leta hai. Bade misses ko zyada weight milta hai. Isliye worst misses separately inspect karte hain.
17. **R² 0.896 kya batata hai?** Test labels ke mean ko predict karne ke comparison mein squared error ka relative reduction batata hai. Ise “89.6% accurate” bolna galat hai.
18. **Kaunsa real failure case dikha sakte ho?** Engine 093 mein predicted 49.78 aur actual 85 the. Signed error −35.22 tha. Ye underestimation hai. Sensor plot dekhkar kisi ek component ko culprit declare nahi kar sakte.
19. **Replay future dekh raha hai kya?** Cycle t ka estimate nikalte waqt extractor sirf t tak ki readings leta hai. Final actual label retrospective evaluation mein dikhaya gaya hai. Ye input feature nahi hai.
20. **RUL slider par kabhi badh kyon jaata hai?** Har window ko independently score kiya jata hai. Noise aur recent readings change hone se estimate badh sakta hai. Training mein monotonic decrease constraint nahi lagaya.
21. **Constant sensor ka kya karte ho?** UI constant history ko mark karti hai. Flat trace meaningful trend nahi deti. Model input order consistent rakhne ke liye CSV mein phir bhi 21 columns chahiye.
22. **CSV upload ka flow kya hai?** Browser UTF-8 BOM handle karta hai, 30 × 21 shape aur finite numeric readings check karta hai. Galat value par row aur column dikhte hain. Valid JSON server par dobara validate hota hai. CSV store nahi hota.
23. **Replay aur uploaded CSV ka answer kaise verify karoge?** Koi engine aur cycle select karo. Usi window ka example download karke wapas upload karo. Gauge aur API estimate do decimal places tak match karne chahiye. Isse export, ordering aur feature path ek saath check hote hain.
24. **Render sleep aur small payload kaise handle kiya?** UI bounded automatic retries aur manual retry deti hai. Returning browser static shell cache se khol sakta hai. First visit par HTML ke liye server wake hona zaroori hai. Fleet summary pehle aati hai, full raw rows sirf selected engine ke liye aati hain.
25. **Real aircraft deployment ke pehle kya evidence chahiye?** Representative operational data, independent fleet validation, sensor quality checks, calibrated uncertainty aur error costs ki domain review chahiye. FD001 ek simulated operating condition aur fault mode cover karta hai. Research demo se maintenance approval infer nahi kar sakte.

## Apni explanation verify karo

Ek engine badlo, ek sensor badlo, phir same cycle par CSV round-trip karo. Interview mein apne shabdon mein explain karo ki engine badalne par naya HTTP request kyon gaya aur slider badalne par kyon nahi. Ye data flow samjha diya to UI, API aur model teeno ka connection clear ho jayega.
