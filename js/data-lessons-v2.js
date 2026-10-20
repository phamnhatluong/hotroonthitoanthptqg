/* Sinh tự động bởi tools/build_lessons_v2.py – ĐỪNG sửa tay. Đáp án số được tính lại bằng chương trình; CHƯA có giáo viên rà soát. */
window.MT_LESSONS_V2_META={"version": 1, "status": "authored_by_MathTutor_numeric_checked_not_teacher_reviewed", "tiers": ["Tầng 1 – Mất gốc", "Tầng 2 – Nắm vững", "Tầng 3 – Luyện thi"]};
window.MT_LESSONS_V2={
 "g09-phan-so": {
  "prereq": [
   "Bảng cửu chương, nhân và chia số nguyên.",
   "Ước chung lớn nhất (ƯCLN) và bội chung nhỏ nhất (BCNN) của hai số nhỏ.",
   "Cộng, trừ số nguyên âm (ví dụ $3-5=-2$)."
  ],
  "intro": [
   "Hãy nghĩ tới một chiếc bánh được cắt thành $6$ phần bằng nhau. Bạn ăn $5$ phần: bạn đã ăn $\\dfrac{5}{6}$ chiếc bánh. Số **dưới** gạch (mẫu) cho biết bánh được chia thành mấy phần bằng nhau; số **trên** gạch (tử) cho biết bạn lấy mấy phần.",
   "**Vì sao cộng phân số phải cùng mẫu?** Chỉ khi các phần có *cùng kích thước* ta mới cộng số phần với nhau được. $\\dfrac12$ chiếc bánh (nửa cái) và $\\dfrac13$ chiếc bánh (một phần ba) là hai miếng to nhỏ khác nhau, nên phải cắt lại cả hai thành miếng $\\dfrac16$ rồi mới đếm. Việc cắt lại đó chính là **quy đồng**.",
   "**Vì sao chia phân số lại là nhân với nghịch đảo?** $\\dfrac23:\\dfrac49$ hỏi \"$\\dfrac49$ nằm trong $\\dfrac23$ mấy lần?\". Lật phân số chia ($\\dfrac49\\to\\dfrac94$) rồi nhân cho cùng kết quả; bạn có thể kiểm tra bằng số thập phân ở ví dụ 3."
  ],
  "symbols": [
   {
    "s": "$\\dfrac{a}{b}$",
    "d": "$a$ là tử số, $b$ là mẫu số và **bắt buộc** $b\\ne0$ (không thể chia bánh thành $0$ phần)."
   },
   {
    "s": "BCNN",
    "d": "Số nhỏ nhất chia hết cho cả hai mẫu; dùng làm mẫu chung cho gọn."
   },
   {
    "s": "Phân số nghịch đảo",
    "d": "Của $\\dfrac{c}{d}$ là $\\dfrac{d}{c}$ (đổi chỗ tử và mẫu, $c\\ne0$)."
   }
  ],
  "types": [
   {
    "name": "Cộng/trừ phân số khác mẫu",
    "signs": "Đề có dấu $+$ hoặc $-$ giữa các phân số mà mẫu khác nhau.",
    "method": [
     "Tìm BCNN của các mẫu.",
     "Đổi mỗi phân số về mẫu đó (nhân cả tử và mẫu với cùng một số).",
     "Cộng/trừ các tử, giữ nguyên mẫu.",
     "Rút gọn nếu được."
    ]
   },
   {
    "name": "Nhân/chia phân số",
    "signs": "Đề có dấu $\\times$ hoặc $:$.",
    "method": [
     "Chia: đổi thành nhân với nghịch đảo.",
     "Nhân tử với tử, mẫu với mẫu (rút gọn chéo trước nếu được).",
     "Rút gọn kết quả."
    ]
   },
   {
    "name": "Biểu thức hỗn hợp",
    "signs": "Có nhiều phép tính và dấu ngoặc.",
    "method": [
     "Ngoặc trước; rồi nhân/chia; cuối cùng cộng/trừ (từ trái sang phải)."
    ]
   }
  ],
  "examples": [
   {
    "title": "Cộng hai phân số khác mẫu",
    "q": "Tính $\\dfrac12+\\dfrac13$.",
    "steps": [
     {
      "do": "BCNN$(2,3)=6$.",
      "why": "Mẫu chung nhỏ nhất để cả hai phân số đổi được."
     },
     {
      "do": "$\\dfrac12=\\dfrac{3}{6}$ và $\\dfrac13=\\dfrac{2}{6}$.",
      "why": "Nhân cả tử và mẫu với cùng số thì giá trị không đổi ($\\dfrac12\\cdot\\dfrac33$ và $\\dfrac13\\cdot\\dfrac22$)."
     },
     {
      "do": "$\\dfrac36+\\dfrac26=\\dfrac56$.",
      "why": "Cùng mẫu rồi nên cộng tử, giữ mẫu."
     }
    ],
    "check": "$0{,}5+0{,}333\\ldots=0{,}8333\\ldots$ và $5:6=0{,}8333\\ldots$ ✓",
    "ans": "$\\frac{5}{6}$",
    "level": "Tầng 1"
   },
   {
    "title": "Trừ ra số âm",
    "q": "Tính $\\dfrac34-\\dfrac56$.",
    "steps": [
     {
      "do": "BCNN$(4,6)=12$.",
      "why": "Mẫu chung."
     },
     {
      "do": "$\\dfrac{9}{12}-\\dfrac{10}{12}$.",
      "why": "$\\dfrac34=\\dfrac{9}{12}$, $\\dfrac56=\\dfrac{10}{12}$."
     },
     {
      "do": "$=\\dfrac{9-10}{12}=-\\dfrac1{12}$.",
      "why": "Tử $9<10$ nên kết quả âm."
     }
    ],
    "check": "$0{,}75-0{,}8333=-0{,}0833=-\\dfrac1{12}$ ✓",
    "ans": "$-\\frac{1}{12}$",
    "level": "Tầng 1"
   },
   {
    "title": "Chia phân số",
    "q": "Tính $\\dfrac23:\\dfrac49$.",
    "steps": [
     {
      "do": "$\\dfrac23:\\dfrac49=\\dfrac23\\cdot\\dfrac94$.",
      "why": "Chia cho phân số = nhân với nghịch đảo."
     },
     {
      "do": "$=\\dfrac{2\\cdot9}{3\\cdot4}=\\dfrac{18}{12}$.",
      "why": "Tử nhân tử, mẫu nhân mẫu."
     },
     {
      "do": "$=\\dfrac32$.",
      "why": "Rút gọn cho $6$."
     }
    ],
    "check": "$0{,}667:0{,}444\\approx1{,}5$ ✓",
    "ans": "$\\frac{3}{2}$",
    "level": "Tầng 1"
   },
   {
    "title": "Thứ tự phép tính",
    "q": "Tính $\\dfrac12+\\dfrac23\\cdot\\dfrac34-1$.",
    "steps": [
     {
      "do": "Nhân trước: $\\dfrac23\\cdot\\dfrac34=\\dfrac12$.",
      "why": "Nhân/chia ưu tiên hơn cộng/trừ."
     },
     {
      "do": "$\\dfrac12+\\dfrac12-1$.",
      "why": "Thay kết quả vừa tính."
     },
     {
      "do": "$=1-1=0$.",
      "why": "Cộng trừ từ trái sang phải."
     }
    ],
    "check": "Thử bằng máy tính hoặc số thập phân: $0{,}5+0{,}5-1=0$ ✓",
    "ans": "$0$",
    "level": "Tầng 2"
   }
  ],
  "casio": {
   "when": "Dùng để **kiểm tra** kết quả sau khi đã tự tính.",
   "steps": [
    "Vào ứng dụng **Calculate** (MENU).",
    "Nhập phân số bằng phím phân số của máy (không gõ dấu \"/\" như số thập phân).",
    "Nhấn phím thực hiện; dùng phím chuyển dạng của máy để đổi giữa phân số và số thập phân."
   ],
   "limit": "Máy hiển thị đúng kết quả nhưng **không cho biết cách làm**; bài tự luận vẫn phải trình bày bước quy đồng. Hướng dẫn này đối chiếu ở mức menu, chưa thử trên máy thật."
  },
  "mistakes": [
   "Cộng cả tử lẫn mẫu: $\\dfrac12+\\dfrac13\\ne\\dfrac25$ (đúng là $\\dfrac56$).",
   "Quên nhân cả **tử** khi đổi mẫu.",
   "Khi chia, lật nhầm phân số bị chia thay vì phân số chia.",
   "Quên rút gọn kết quả."
  ],
  "practice": {
   "Tầng 1 – Mất gốc": [
    {
     "q": "$\\dfrac15+\\dfrac25$",
     "ans": "$\\frac{3}{5}$",
     "sol": "Cùng mẫu: $\\dfrac{1+2}{5}$."
    },
    {
     "q": "$\\dfrac14+\\dfrac16$",
     "ans": "$\\frac{5}{12}$",
     "sol": "Mẫu chung $12$: $\\dfrac3{12}+\\dfrac2{12}$."
    },
    {
     "q": "$\\dfrac56-\\dfrac13$",
     "ans": "$\\frac{1}{2}$",
     "sol": "$\\dfrac56-\\dfrac26=\\dfrac36=\\dfrac12$."
    },
    {
     "q": "$\\dfrac23\\cdot\\dfrac35$",
     "ans": "$\\frac{2}{5}$",
     "sol": "$\\dfrac{6}{15}=\\dfrac25$."
    },
    {
     "q": "$\\dfrac34:\\dfrac38$",
     "ans": "$2$",
     "sol": "$\\dfrac34\\cdot\\dfrac83=2$."
    }
   ],
   "Tầng 2 – Nắm vững": [
    {
     "q": "$\\dfrac23+\\dfrac34-\\dfrac56$",
     "ans": "$\\frac{7}{12}$",
     "sol": "Mẫu chung $12$: $\\dfrac{8+9-10}{12}$."
    },
    {
     "q": "$\\left(-\\dfrac25\\right)\\cdot\\dfrac{15}{8}$",
     "ans": "$-\\frac{3}{4}$",
     "sol": "Rút gọn chéo: $-\\dfrac{2\\cdot15}{5\\cdot8}=-\\dfrac{30}{40}$."
    },
    {
     "q": "$\\dfrac12:\\left(\\dfrac34-\\dfrac14\\right)$",
     "ans": "$1$",
     "sol": "Ngoặc trước: $\\dfrac12$; rồi $\\dfrac12:\\dfrac12=1$."
    }
   ],
   "Tầng 3 – Luyện thi": [
    {
     "q": "$\\dfrac1{1\\cdot2}+\\dfrac1{2\\cdot3}+\\dfrac1{3\\cdot4}+\\dfrac1{4\\cdot5}$",
     "ans": "$\\frac{4}{5}$",
     "sol": "Viết $\\dfrac1{k(k+1)}=\\dfrac1k-\\dfrac1{k+1}$; các số hạng ở giữa triệt tiêu, còn $1-\\dfrac15$."
    },
    {
     "q": "Tìm $x$: $x+\\dfrac23=\\dfrac56$",
     "ans": "$x=\\frac{1}{6}$",
     "sol": "$x=\\dfrac56-\\dfrac46=\\dfrac16$."
    },
    {
     "q": "Tìm $x$: $x:\\dfrac35=\\dfrac59$",
     "ans": "$x=\\frac{1}{3}$",
     "sol": "$x=\\dfrac59\\cdot\\dfrac35=\\dfrac{15}{45}=\\dfrac13$."
    }
   ]
  },
  "selfcheck": [
   {
    "q": "Vì sao $\\dfrac12+\\dfrac13$ không bằng $\\dfrac25$?",
    "a": "Vì hai miếng khác kích thước; phải quy đồng về $\\dfrac36+\\dfrac26$ rồi mới cộng tử."
   },
   {
    "q": "Muốn chia cho $\\dfrac47$ ta làm gì?",
    "a": "Nhân với $\\dfrac74$."
   },
   {
    "q": "Mẫu số có được bằng $0$ không?",
    "a": "Không."
   }
  ]
 },
 "g09-pt-bac-nhat": {
  "prereq": [
   "Cộng, trừ, nhân số nguyên (kể cả số âm).",
   "Quy tắc rút gọn phân số.",
   "Phá ngoặc: $a(b+c)=ab+ac$."
  ],
  "intro": [
   "Phương trình giống một chiếc **cân thăng bằng**: vế trái bằng vế phải. Muốn cân vẫn thăng bằng, cái gì làm với bên này phải làm với bên kia. Giải phương trình là làm cho $x$ đứng **một mình** ở một bên.",
   "**Chuyển vế đổi dấu** thực chất là: cộng (hoặc trừ) cùng một số vào cả hai vế. Ví dụ $x+3=7$: trừ $3$ ở cả hai vế được $x=4$; ta thường nói gọn là \"chuyển $+3$ sang phải thành $-3$\".",
   "Phương trình $ax+b=0$ với $a\\ne0$ luôn có **đúng một** nghiệm $x=-\\dfrac ba$. Nếu sau khi rút gọn $x$ biến mất, phương trình hoặc vô nghiệm hoặc nghiệm đúng với mọi $x$."
  ],
  "symbols": [
   {
    "s": "$x$",
    "d": "Ẩn số – số cần tìm."
   },
   {
    "s": "Nghiệm",
    "d": "Giá trị của $x$ làm hai vế bằng nhau."
   },
   {
    "s": "$S$",
    "d": "Tập nghiệm: tập hợp mọi nghiệm; viết $S=\\{5\\}$, $S=\\varnothing$ (vô nghiệm)."
   }
  ],
  "types": [
   {
    "name": "Dạng $ax+b=c$",
    "signs": "Chỉ có một $x$, hệ số rõ ràng.",
    "method": [
     "Chuyển $b$ sang vế phải (đổi dấu).",
     "Chia hai vế cho $a$."
    ]
   },
   {
    "name": "Có ngoặc hoặc $x$ ở hai vế",
    "signs": "Có $2(x-3)$ hoặc $3x+1=x+7$.",
    "method": [
     "Phá ngoặc.",
     "Gom các số hạng chứa $x$ về một vế, số còn lại về vế kia.",
     "Thu gọn rồi chia cho hệ số của $x$."
    ]
   },
   {
    "name": "Có phân số",
    "signs": "Có $\\dfrac x2$, $\\dfrac{x+1}3$…",
    "method": [
     "Nhân hai vế với BCNN các mẫu để khử mẫu.",
     "Giải như dạng trên."
    ]
   }
  ],
  "examples": [
   {
    "title": "Dạng cơ bản",
    "q": "Giải $3x+5=20$.",
    "steps": [
     {
      "do": "$3x=20-5=15$.",
      "why": "Chuyển $+5$ sang vế phải thành $-5$."
     },
     {
      "do": "$x=15:3=5$.",
      "why": "Chia hai vế cho hệ số của $x$."
     }
    ],
    "check": "Thay $x=5$: $3\\cdot5+5=20$ ✓",
    "ans": "$x=5$",
    "level": "Tầng 1"
   },
   {
    "title": "Có ngoặc, $x$ hai vế",
    "q": "Giải $2(x-3)=x+4$.",
    "steps": [
     {
      "do": "$2x-6=x+4$.",
      "why": "Phá ngoặc: nhân $2$ cho cả $x$ và $-3$."
     },
     {
      "do": "$2x-x=4+6$.",
      "why": "Gom $x$ về trái, số về phải (đổi dấu khi chuyển)."
     },
     {
      "do": "$x=10$.",
      "why": "Thu gọn."
     }
    ],
    "check": "Thay $x=10$: vế trái $2\\cdot7=14$, vế phải $10+4=14$ ✓",
    "ans": "$x=10$",
    "level": "Tầng 1"
   },
   {
    "title": "Có phân số",
    "q": "Giải $\\dfrac x2+\\dfrac x3=5$.",
    "steps": [
     {
      "do": "Nhân hai vế với $6$: $3x+2x=30$.",
      "why": "BCNN$(2,3)=6$ khử hết mẫu."
     },
     {
      "do": "$5x=30$.",
      "why": "Cộng hai hạng tử đồng dạng."
     },
     {
      "do": "$x=6$.",
      "why": "Chia cho $5$."
     }
    ],
    "check": "Thay $x=6$: $3+2=5$ ✓",
    "ans": "$x=6$",
    "level": "Tầng 2"
   },
   {
    "title": "Trường hợp đặc biệt",
    "q": "Giải $2x+3=2x+5$.",
    "steps": [
     {
      "do": "$2x-2x=5-3$.",
      "why": "Gom $x$ về một vế."
     },
     {
      "do": "$0=2$ (vô lý).",
      "why": "$x$ biến mất và còn mệnh đề sai."
     },
     {
      "do": "Phương trình **vô nghiệm**, $S=\\varnothing$.",
      "why": "Không giá trị nào của $x$ làm hai vế bằng nhau."
     }
    ],
    "check": "Thử $x=1$: $5\\ne7$; thử $x=-2$: $-1\\ne1$ ✓",
    "ans": "$S=\\varnothing$",
    "level": "Tầng 2"
   }
  ],
  "casio": {
   "when": "Kiểm tra nghiệm bằng cách thế vào, hoặc dùng chức năng giải phương trình (SOLVE) nếu máy có.",
   "steps": [
    "Nhập vế trái với $x$ là biến của máy; thế giá trị nghiệm vừa tìm.",
    "So sánh với vế phải."
   ],
   "limit": "SOLVE chỉ cho nghiệm số; bài tự luận cần trình bày biến đổi. Chưa thử trên máy thật."
  },
  "mistakes": [
   "Chuyển vế **không đổi dấu**.",
   "Phá ngoặc chỉ nhân cho số hạng đầu: $2(x-3)\\ne2x-3$.",
   "Khử mẫu mà quên nhân cho vế phải.",
   "Quên thử lại nghiệm."
  ],
  "practice": {
   "Tầng 1 – Mất gốc": [
    {
     "q": "$x+4=10$",
     "ans": "$x=6$",
     "sol": "$x=10-4$."
    },
    {
     "q": "$2x-1=9$",
     "ans": "$x=5$",
     "sol": "$2x=10$, $x=5$."
    },
    {
     "q": "$5x=3x+8$",
     "ans": "$x=4$",
     "sol": "$2x=8$."
    },
    {
     "q": "$-3x+2=11$",
     "ans": "$x=-3$",
     "sol": "$-3x=9$, $x=-3$."
    }
   ],
   "Tầng 2 – Nắm vững": [
    {
     "q": "$4x-3=x+9$",
     "ans": "$x=4$",
     "sol": "$3x=12$."
    },
    {
     "q": "$\\dfrac x2+1=4$",
     "ans": "$x=6$",
     "sol": "$\\dfrac x2=3$."
    },
    {
     "q": "$3x=5x$",
     "ans": "$x=0$",
     "sol": "$-2x=0$."
    }
   ],
   "Tầng 3 – Luyện thi": [
    {
     "q": "$2(x-3)=0$",
     "ans": "$x=3$",
     "sol": "Chia hai vế cho $2$ trước cho gọn."
    },
    {
     "q": "$5x-10=3x+4$",
     "ans": "$x=7$",
     "sol": "$2x=14$."
    },
    {
     "q": "Tìm $m$ để $x=2$ là nghiệm của $3x+m=10$.",
     "ans": "$m=4$",
     "sol": "Thay $x=2$: $6+m=10$."
    }
   ]
  },
  "selfcheck": [
   {
    "q": "\"Chuyển vế đổi dấu\" thực chất là gì?",
    "a": "Cộng/trừ cùng một số vào cả hai vế."
   },
   {
    "q": "Khi nào phương trình vô nghiệm?",
    "a": "Khi thu gọn, $x$ biến mất và còn mệnh đề sai (ví dụ $0=2$)."
   }
  ]
 },
 "g09-hang-dang-thuc": {
  "prereq": [
   "Phá ngoặc và nhân đa thức: $(a+b)(c+d)=ac+ad+bc+bd$.",
   "Bình phương một số, đặc biệt là số âm: $(-3)^2=9$.",
   "Cộng hạng tử đồng dạng."
  ],
  "intro": [
   "**Hằng đẳng thức** là những đẳng thức luôn đúng với mọi giá trị của chữ. Chúng giúp mở ngoặc nhanh và, quan trọng hơn, giúp **gộp ngược** một biểu thức thành tích (phân tích thành nhân tử) – kỹ năng dùng khắp nơi: giải phương trình, rút gọn phân thức, rút gọn căn.",
   "Hãy tự thấy vì sao $(a+b)^2\\ne a^2+b^2$: $(a+b)^2=(a+b)(a+b)=a^2+ab+ba+b^2=a^2+2ab+b^2$. Phần $2ab$ chính là hai \"tích chéo\" mà người mới học hay quên. Thử $a=1,b=2$: $(1+2)^2=9$ còn $1^2+2^2=5$.",
   "**Cách nhận ra:** nhìn số hạng đầu và cuối có phải là bình phương không, rồi kiểm tra số hạng giữa có bằng $2\\times$ tích hai \"gốc\" không."
  ],
  "symbols": [
   {
    "s": "$a,b$",
    "d": "Có thể là số, chữ hay cả biểu thức: với $(2x-1)^2$ thì $a=2x$, $b=1$."
   },
   {
    "s": "Nhân tử",
    "d": "Các thừa số khi viết biểu thức dưới dạng tích."
   }
  ],
  "types": [
   {
    "name": "Khai triển bình phương",
    "signs": "$(\\ldots\\pm\\ldots)^2$.",
    "method": [
     "Xác định $a$ và $b$.",
     "Viết $a^2\\pm2ab+b^2$ rồi thay vào.",
     "Cẩn thận dấu và hệ số khi $a$ hoặc $b$ có hệ số."
    ]
   },
   {
    "name": "Hiệu hai bình phương",
    "signs": "Dạng $\\square^2-\\triangle^2$, ví dụ $4x^2-25$.",
    "method": [
     "Viết mỗi số hạng thành bình phương: $(2x)^2-5^2$.",
     "Áp dụng $a^2-b^2=(a-b)(a+b)$."
    ]
   },
   {
    "name": "Tách hạng tử $x^2+sx+p$",
    "signs": "Tam thức bậc hai không phải bình phương hoàn hảo.",
    "method": [
     "Tìm hai số có **tích** bằng $p$ và **tổng** bằng $s$.",
     "Viết $(x+u)(x+v)$."
    ]
   }
  ],
  "examples": [
   {
    "title": "Khai triển",
    "q": "Khai triển $(2x-1)^2$.",
    "steps": [
     {
      "do": "$a=2x$, $b=1$.",
      "why": "Nhìn ra gốc của hai bình phương."
     },
     {
      "do": "$a^2-2ab+b^2=(2x)^2-2\\cdot2x\\cdot1+1^2$.",
      "why": "Dấu trừ trong ngoặc nên số hạng giữa mang dấu trừ."
     },
     {
      "do": "$=4x^2-4x+1$.",
      "why": "$(2x)^2=4x^2$ (cả $2$ cũng bình phương)."
     }
    ],
    "check": "Thử $x=1$: $(2-1)^2=1$ và $4-4+1=1$ ✓",
    "ans": "$4x^2-4x+1$",
    "level": "Tầng 1"
   },
   {
    "title": "Hiệu hai bình phương",
    "q": "Phân tích $4x^2-25$.",
    "steps": [
     {
      "do": "$4x^2=(2x)^2$ và $25=5^2$.",
      "why": "Nhận ra hai bình phương."
     },
     {
      "do": "$=(2x-5)(2x+5)$.",
      "why": "$a^2-b^2=(a-b)(a+b)$."
     }
    ],
    "check": "Nhân lại: $(2x-5)(2x+5)=4x^2-25$ ✓. Thử $x=3$: $36-25=11$, $1\\cdot11=11$ ✓",
    "ans": "$(2x-5)(2x+5)$",
    "level": "Tầng 1"
   },
   {
    "title": "Tách hạng tử",
    "q": "Phân tích $x^2-5x+6$.",
    "steps": [
     {
      "do": "Tìm hai số tích $6$, tổng $-5$.",
      "why": "Cần $u\\cdot v=6$ và $u+v=-5$."
     },
     {
      "do": "Các cặp tích $6$: $(1,6),(2,3),(-1,-6),(-2,-3)$; chỉ $(-2)+(-3)=-5$.",
      "why": "Liệt kê cho chắc."
     },
     {
      "do": "$=(x-2)(x-3)$.",
      "why": "Ghi theo dạng $(x+u)(x+v)$."
     }
    ],
    "check": "Thử $x=0$: $6=(-2)(-3)$ ✓; $x=1$: $2=(-1)(-2)$ ✓",
    "ans": "$(x-2)(x-3)$",
    "level": "Tầng 2"
   },
   {
    "title": "Tính nhanh",
    "q": "Tính $101^2$ và $51\\cdot49$ không dùng máy.",
    "steps": [
     {
      "do": "$101^2=(100+1)^2=10000+200+1=10201$.",
      "why": "Tách $101=100+1$."
     },
     {
      "do": "$51\\cdot49=(50+1)(50-1)=2500-1=2499$.",
      "why": "Hiệu hai bình phương."
     }
    ],
    "check": "Dùng máy tính: $10201$ và $2499$ ✓",
    "ans": "$10201$ và $2499$",
    "level": "Tầng 2"
   }
  ],
  "casio": null,
  "mistakes": [
   "$(a+b)^2=a^2+b^2$ (thiếu $2ab$).",
   "Bỏ sót hệ số: $(2x)^2=4x^2$, không phải $2x^2$.",
   "Nhầm dấu số hạng giữa: $(a-b)^2=a^2-2ab+b^2$.",
   "Nhầm hiệu hai lập phương với lập phương của hiệu."
  ],
  "practice": {
   "Tầng 1 – Mất gốc": [
    {
     "q": "Khai triển $(x+3)^2$",
     "ans": "$x^2+6x+9$",
     "sol": "$a=x,b=3$: $x^2+2\\cdot x\\cdot3+9$."
    },
    {
     "q": "Khai triển $(x-4)(x+4)$",
     "ans": "$x^2-16$",
     "sol": "Hiệu hai bình phương."
    },
    {
     "q": "Phân tích $x^2-6x+9$",
     "ans": "$(x-3)^2$",
     "sol": "$x^2-2\\cdot x\\cdot3+3^2$."
    }
   ],
   "Tầng 2 – Nắm vững": [
    {
     "q": "Phân tích $9x^2+12x+4$",
     "ans": "$(3x+2)^2$",
     "sol": "$(3x)^2+2\\cdot3x\\cdot2+2^2$."
    },
    {
     "q": "Phân tích $x^3-8$",
     "ans": "$(x-2)(x^2+2x+4)$",
     "sol": "$a^3-b^3=(a-b)(a^2+ab+b^2)$ với $a=x,b=2$."
    },
    {
     "q": "Phân tích $x^2+7x+12$",
     "ans": "$(x+3)(x+4)$",
     "sol": "Tích $12$, tổng $7$: $3$ và $4$."
    }
   ],
   "Tầng 3 – Luyện thi": [
    {
     "q": "Phân tích $x^4-1$ thành ba nhân tử",
     "ans": "$(x-1)(x+1)(x^2+1)$",
     "sol": "$x^4-1=(x^2-1)(x^2+1)$ rồi phân tích tiếp $x^2-1$."
    },
    {
     "q": "Phân tích $x^3+27$",
     "ans": "$(x+3)(x^2-3x+9)$",
     "sol": "$a^3+b^3=(a+b)(a^2-ab+b^2)$."
    },
    {
     "q": "Tính nhanh $2024^2-2023^2$",
     "ans": "$4047$",
     "sol": "$(2024-2023)(2024+2023)=1\\cdot4047$."
    }
   ]
  },
  "selfcheck": [
   {
    "q": "Vì sao $(a+b)^2\\ne a^2+b^2$?",
    "a": "Vì khi nhân $(a+b)(a+b)$ còn hai tích chéo $ab+ba=2ab$."
   },
   {
    "q": "Khi nào dùng được $a^2-b^2=(a-b)(a+b)$?",
    "a": "Khi biểu thức là hiệu của hai bình phương."
   }
  ]
 },
 "g09-can-bac-hai": {
  "prereq": [
   "Bình phương và các số chính phương: $1,4,9,16,25,36,49,64,81,100,121,144$.",
   "Phân tích một số ra thừa số nguyên tố.",
   "Hằng đẳng thức $a^2-b^2=(a-b)(a+b)$."
  ],
  "intro": [
   "$\\sqrt{a}$ (với $a\\ge0$) là số **không âm** mà bình phương lên được $a$. Ví dụ $\\sqrt{25}=5$ vì $5^2=25$ (không phải $-5$, vì căn bậc hai số học luôn $\\ge0$).",
   "Điều kiện để $\\sqrt{A}$ có nghĩa: $A\\ge0$. Ví dụ $\\sqrt{x-2}$ có nghĩa khi $x\\ge2$.",
   "**Rút gọn căn** là kéo thừa số chính phương ra ngoài: $\\sqrt{48}=\\sqrt{16\\cdot3}=4\\sqrt3$. **Trục căn thức** là biến mẫu có căn thành mẫu số nguyên bằng cách nhân tử và mẫu với **biểu thức liên hợp** (đổi dấu giữa hai số hạng) để dùng $(a-b)(a+b)=a^2-b^2$."
  ],
  "symbols": [
   {
    "s": "$\\sqrt{A}$",
    "d": "Căn bậc hai số học của $A$, chỉ xác định khi $A\\ge0$, kết quả $\\ge0$."
   },
   {
    "s": "$|a|$",
    "d": "Giá trị tuyệt đối: $|a|=a$ nếu $a\\ge0$, $|a|=-a$ nếu $a<0$."
   },
   {
    "s": "Biểu thức liên hợp",
    "d": "Của $\\sqrt a-\\sqrt b$ là $\\sqrt a+\\sqrt b$ (và ngược lại)."
   }
  ],
  "types": [
   {
    "name": "Đưa thừa số ra ngoài căn",
    "signs": "Số dưới căn có ước là số chính phương.",
    "method": [
     "Tách số dưới căn thành tích có thừa số chính phương.",
     "Áp dụng $\\sqrt{ab}=\\sqrt a\\sqrt b$ ($a,b\\ge0$)."
    ]
   },
   {
    "name": "Cộng trừ căn đồng dạng",
    "signs": "Các căn sau khi rút gọn cùng phần $\\sqrt{\\cdot}$.",
    "method": [
     "Rút gọn từng căn.",
     "Cộng/trừ hệ số như cộng hạng tử đồng dạng."
    ]
   },
   {
    "name": "Trục căn thức ở mẫu",
    "signs": "Mẫu có $\\sqrt{\\cdot}$.",
    "method": [
     "Mẫu một căn: nhân tử và mẫu với chính căn đó.",
     "Mẫu $\\sqrt a\\pm\\sqrt b$: nhân với liên hợp."
    ]
   }
  ],
  "examples": [
   {
    "title": "Đưa thừa số ra ngoài",
    "q": "Rút gọn $\\sqrt{48}$.",
    "steps": [
     {
      "do": "$48=16\\cdot3$.",
      "why": "$16$ là số chính phương lớn nhất chia hết $48$."
     },
     {
      "do": "$\\sqrt{48}=\\sqrt{16}\\cdot\\sqrt3$.",
      "why": "$\\sqrt{ab}=\\sqrt a\\sqrt b$."
     },
     {
      "do": "$=4\\sqrt3$.",
      "why": "$\\sqrt{16}=4$."
     }
    ],
    "check": "Máy tính: $\\sqrt{48}\\approx6{,}928$ và $4\\sqrt3\\approx6{,}928$ ✓",
    "ans": "$4\\sqrt3$",
    "level": "Tầng 1"
   },
   {
    "title": "Cộng trừ căn",
    "q": "Tính $\\sqrt{12}+\\sqrt{27}-\\sqrt3$.",
    "steps": [
     {
      "do": "$\\sqrt{12}=2\\sqrt3$, $\\sqrt{27}=3\\sqrt3$.",
      "why": "Rút gọn từng căn."
     },
     {
      "do": "$2\\sqrt3+3\\sqrt3-\\sqrt3$.",
      "why": "Giờ cùng $\\sqrt3$."
     },
     {
      "do": "$=(2+3-1)\\sqrt3=4\\sqrt3$.",
      "why": "Cộng hệ số."
     }
    ],
    "check": "Số: $3{,}464+5{,}196-1{,}732=6{,}928=4\\sqrt3$ ✓",
    "ans": "$4\\sqrt3$",
    "level": "Tầng 1"
   },
   {
    "title": "Trục căn một số hạng",
    "q": "Trục căn thức: $\\dfrac1{\\sqrt3-1}$.",
    "steps": [
     {
      "do": "Liên hợp của $\\sqrt3-1$ là $\\sqrt3+1$.",
      "why": "Đổi dấu giữa hai số hạng."
     },
     {
      "do": "$\\dfrac{1\\cdot(\\sqrt3+1)}{(\\sqrt3-1)(\\sqrt3+1)}$.",
      "why": "Nhân cả tử và mẫu để giá trị không đổi."
     },
     {
      "do": "Mẫu $=3-1=2$, kết quả $\\dfrac{\\sqrt3+1}{2}$.",
      "why": "$(a-b)(a+b)=a^2-b^2$."
     }
    ],
    "check": "Số: $1/0{,}732=1{,}366$ và $(1{,}732+1)/2=1{,}366$ ✓",
    "ans": "$\\dfrac{\\sqrt3+1}{2}$",
    "level": "Tầng 2"
   },
   {
    "title": "Giá trị tuyệt đối",
    "q": "Tính $\\sqrt{(-3)^2}$.",
    "steps": [
     {
      "do": "$(-3)^2=9$.",
      "why": "Bình phương trước."
     },
     {
      "do": "$\\sqrt9=3$.",
      "why": "Căn số học không âm."
     }
    ],
    "check": "Luôn có $\\sqrt{a^2}=|a|$; ở đây $|-3|=3$ ✓",
    "ans": "$3$ (không phải $-3$)",
    "level": "Tầng 2"
   }
  ],
  "casio": {
   "when": "Kiểm tra đáp án dạng căn bằng số thập phân.",
   "steps": [
    "Vào **Calculate**; nhập biểu thức ban đầu và đáp án của bạn riêng rẽ.",
    "So hai giá trị thập phân (hoặc dùng dạng hiển thị tự nhiên nếu máy hỗ trợ)."
   ],
   "limit": "Hai biểu thức bằng nhau ở vài chữ số thập phân chưa chắc bằng nhau tuyệt đối; cần chứng minh bằng biến đổi. Chưa thử trên máy thật."
  },
  "mistakes": [
   "$\\sqrt{a+b}=\\sqrt a+\\sqrt b$ (sai: $\\sqrt{9+16}=5\\ne3+4$).",
   "$\\sqrt{a^2}=a$ mà quên $|a|$.",
   "Trục căn mà chỉ nhân mẫu.",
   "Quên điều kiện biểu thức dưới căn $\\ge0$."
  ],
  "practice": {
   "Tầng 1 – Mất gốc": [
    {
     "q": "Rút gọn $\\sqrt{50}$",
     "ans": "$5\\sqrt2$",
     "sol": "$\\sqrt{25\\cdot2}$."
    },
    {
     "q": "Tính $\\sqrt8\\cdot\\sqrt2$",
     "ans": "$4$",
     "sol": "$\\sqrt{16}$."
    },
    {
     "q": "Tính $\\sqrt{45}:\\sqrt5$",
     "ans": "$3$",
     "sol": "$\\sqrt{45:5}=\\sqrt9$."
    }
   ],
   "Tầng 2 – Nắm vững": [
    {
     "q": "Tính $\\sqrt{50}-\\sqrt{18}$",
     "ans": "$2\\sqrt2$",
     "sol": "$5\\sqrt2-3\\sqrt2$."
    },
    {
     "q": "Tính $(\\sqrt2+1)(\\sqrt2-1)$",
     "ans": "$1$",
     "sol": "$2-1$."
    },
    {
     "q": "Trục căn $\\dfrac6{\\sqrt5+\\sqrt2}$",
     "ans": "$2(\\sqrt5-\\sqrt2)$",
     "sol": "Nhân liên hợp: mẫu $5-2=3$."
    }
   ],
   "Tầng 3 – Luyện thi": [
    {
     "q": "Rút gọn $\\sqrt{7+4\\sqrt3}$",
     "ans": "$2+\\sqrt3$",
     "sol": "$7+4\\sqrt3=(2+\\sqrt3)^2$ vì $4+3+4\\sqrt3$."
    },
    {
     "q": "Tính $\\dfrac1{\\sqrt2+1}+\\dfrac1{\\sqrt3+\\sqrt2}$",
     "ans": "$\\sqrt3-1$",
     "sol": "Trục từng phân số: $(\\sqrt2-1)+(\\sqrt3-\\sqrt2)$."
    },
    {
     "q": "Tìm $x$ để $\\sqrt{x-2}$ có nghĩa",
     "ans": "$x\\ge2$",
     "sol": "Biểu thức dưới căn $\\ge0$."
    }
   ]
  },
  "selfcheck": [
   {
    "q": "$\\sqrt{(-5)^2}$ bằng bao nhiêu và vì sao?",
    "a": "$5$, vì căn bậc hai số học không âm; $\\sqrt{a^2}=|a|$."
   },
   {
    "q": "Vì sao nhân liên hợp lại mất căn ở mẫu?",
    "a": "Vì $(\\sqrt a-\\sqrt b)(\\sqrt a+\\sqrt b)=a-b$."
   }
  ]
 },
 "g10-pt-bac-hai": {
  "prereq": [
   "Giải phương trình bậc nhất.",
   "Hằng đẳng thức và phân tích đa thức thành nhân tử.",
   "Căn bậc hai: $\\sqrt{25}=5$."
  ],
  "intro": [
   "Phương trình bậc hai có dạng $ax^2+bx+c=0$ với $a\\ne0$. Vì sao cần $a\\ne0$? Nếu $a=0$ thì còn $bx+c=0$ – chỉ là phương trình bậc nhất.",
   "**Biệt thức** $\\Delta=b^2-4ac$ cho biết có bao nhiêu nghiệm thực mà *chưa cần giải*: $\\Delta>0$ hai nghiệm phân biệt, $\\Delta=0$ nghiệm kép, $\\Delta<0$ vô nghiệm (trong tập số thực).",
   "Công thức nghiệm đến từ việc \"hoàn thiện bình phương\": $ax^2+bx+c=0\\iff\\left(x+\\dfrac b{2a}\\right)^2=\\dfrac{\\Delta}{4a^2}$. Từ đây thấy ngay $\\Delta<0$ thì vế phải âm, không có $x$ thực nào bình phương lên ra số âm.",
   "**Định lý Viète:** nếu có hai nghiệm $x_1,x_2$ thì $x_1+x_2=-\\dfrac ba$, $x_1x_2=\\dfrac ca$. Dùng để nhẩm nghiệm và tính biểu thức đối xứng mà không cần tìm nghiệm."
  ],
  "symbols": [
   {
    "s": "$a,b,c$",
    "d": "Hệ số: $a$ đi với $x^2$, $b$ đi với $x$, $c$ là số hạng tự do (kèm dấu)."
   },
   {
    "s": "$\\Delta$",
    "d": "Đọc là \"đen-ta\" (delta), $\\Delta=b^2-4ac$."
   },
   {
    "s": "$\\Delta'$",
    "d": "Khi $b=2b'$ (hệ số $x$ chẵn): $\\Delta'=b'^2-ac$."
   },
   {
    "s": "$x_1,x_2$",
    "d": "Hai nghiệm của phương trình."
   }
  ],
  "types": [
   {
    "name": "Giải bằng $\\Delta$",
    "signs": "Phương trình đã ở dạng $ax^2+bx+c=0$.",
    "method": [
     "Xác định $a,b,c$ (kèm dấu).",
     "Tính $\\Delta=b^2-4ac$.",
     "Xét dấu $\\Delta$; nếu $\\Delta\\ge0$ thì $x=\\dfrac{-b\\pm\\sqrt\\Delta}{2a}$.",
     "Thử lại nghiệm."
    ]
   },
   {
    "name": "Nhẩm nghiệm bằng Viète",
    "signs": "Hệ số nhỏ, $a=1$.",
    "method": [
     "Tìm hai số có tổng $-\\dfrac ba$ và tích $\\dfrac ca$.",
     "Kiểm tra bằng cách thay vào."
    ]
   },
   {
    "name": "Biện luận theo tham số $m$",
    "signs": "Hệ số chứa $m$; hỏi số nghiệm.",
    "method": [
     "Lập $\\Delta$ (hoặc $\\Delta'$) theo $m$.",
     "Giải bất phương trình theo yêu cầu: $>0$, $=0$ hoặc $<0$."
    ]
   }
  ],
  "examples": [
   {
    "title": "Hai nghiệm phân biệt",
    "q": "Giải $2x^2-3x-2=0$.",
    "steps": [
     {
      "do": "$a=2$, $b=-3$, $c=-2$.",
      "why": "Đọc hệ số kèm dấu."
     },
     {
      "do": "$\\Delta=(-3)^2-4\\cdot2\\cdot(-2)=9+16=25$.",
      "why": "Chú ý $-4ac$ với $c$ âm ra số dương."
     },
     {
      "do": "$\\Delta>0$ nên $x=\\dfrac{3\\pm5}{4}$.",
      "why": "$\\sqrt{25}=5$ và $-b=3$."
     },
     {
      "do": "$x_1=2$, $x_2=-\\dfrac12$.",
      "why": "$\\dfrac{3+5}4=2$; $\\dfrac{3-5}4=-\\dfrac12$."
     }
    ],
    "check": "Thay $x=2$: $8-6-2=0$ ✓; $x=-\\dfrac12$: $\\dfrac12+\\dfrac32-2=0$ ✓",
    "ans": "$S=\\{2;-\\dfrac12\\}$",
    "level": "Tầng 1"
   },
   {
    "title": "Nghiệm kép",
    "q": "Giải $x^2-4x+4=0$.",
    "steps": [
     {
      "do": "$\\Delta=16-16=0$.",
      "why": "$a=1,b=-4,c=4$."
     },
     {
      "do": "$x=\\dfrac{4}{2}=2$ (nghiệm kép).",
      "why": "Khi $\\Delta=0$, hai nghiệm trùng nhau: $-\\dfrac b{2a}$."
     }
    ],
    "check": "Nhận ra $x^2-4x+4=(x-2)^2$ ✓",
    "ans": "$S=\\{2\\}$",
    "level": "Tầng 1"
   },
   {
    "title": "Vô nghiệm",
    "q": "Giải $x^2-2x+5=0$.",
    "steps": [
     {
      "do": "$\\Delta=4-20=-16<0$.",
      "why": "$a=1,b=-2,c=5$."
     },
     {
      "do": "Phương trình vô nghiệm thực.",
      "why": "$\\Delta<0$."
     }
    ],
    "check": "Viết $x^2-2x+5=(x-1)^2+4\\ge4>0$ nên không bao giờ bằng $0$ ✓",
    "ans": "$S=\\varnothing$",
    "level": "Tầng 2"
   },
   {
    "title": "Tham số",
    "q": "Tìm $m$ để $x^2-2x+m=0$ có hai nghiệm phân biệt.",
    "steps": [
     {
      "do": "$a=1$, $b'=-1$, $c=m$.",
      "why": "$b=-2$ chẵn nên dùng $\\Delta'$."
     },
     {
      "do": "$\\Delta'=1-m$.",
      "why": "$\\Delta'=b'^2-ac=1-m$."
     },
     {
      "do": "Hai nghiệm phân biệt $\\iff\\Delta'>0\\iff m<1$.",
      "why": "Giải bất phương trình bậc nhất."
     }
    ],
    "check": "Thử $m=0$: $x(x-2)=0$ có hai nghiệm ✓; $m=2$: $\\Delta'=-1<0$ ✓",
    "ans": "$m<1$",
    "level": "Tầng 3"
   },
   {
    "title": "Viète: tính không cần giải",
    "q": "Gọi $x_1,x_2$ là nghiệm $x^2-5x+6=0$. Tính $x_1^2+x_2^2$.",
    "steps": [
     {
      "do": "$x_1+x_2=5$, $x_1x_2=6$.",
      "why": "Viète với $a=1$."
     },
     {
      "do": "$x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2$.",
      "why": "Từ $(x_1+x_2)^2=x_1^2+2x_1x_2+x_2^2$."
     },
     {
      "do": "$=25-12=13$.",
      "why": "Thay số."
     }
    ],
    "check": "Giải thật: nghiệm $2,3$; $4+9=13$ ✓",
    "ans": "$13$",
    "level": "Tầng 3"
   }
  ],
  "casio": {
   "when": "Kiểm tra nghiệm; **không** thay cho trình bày $\\Delta$ trong bài tự luận.",
   "steps": [
    "MENU → **Equation/Func** (fx-580VN X).",
    "Chọn **Polynomial**, bậc $2$.",
    "Nhập lần lượt $a,b,c$ rồi thực hiện để xem nghiệm."
   ],
   "limit": "Nghiệm vô tỉ hiện dạng căn hoặc gần đúng tùy cài đặt; nghiệm phức xuất hiện nếu $\\Delta<0$. Đối chiếu ở mức menu theo tài liệu Casio, chưa thử trên máy thật. Với phương trình chứa tham số, máy không giải được."
  },
  "mistakes": [
   "Sai dấu $b$ hoặc $c$ khi tính $\\Delta$.",
   "Quên bình phương: $b^2$ với $b=-3$ là $9$.",
   "Viết $\\sqrt\\Delta$ rồi chia chỉ $2$ thay vì $2a$.",
   "Dùng Viète khi chưa kiểm tra $\\Delta\\ge0$."
  ],
  "practice": {
   "Tầng 1 – Mất gốc": [
    {
     "q": "Xác định $a,b,c$ của $x^2-5x+6=0$ rồi giải",
     "ans": "$S=\\{2;3\\}$",
     "sol": "$\\Delta=25-24=1$; $x=\\dfrac{5\\pm1}{2}$."
    },
    {
     "q": "Giải $x^2+x-6=0$",
     "ans": "$S=\\{-3;2\\}$",
     "sol": "$\\Delta=1+24=25$; $x=\\dfrac{-1\\pm5}{2}$."
    },
    {
     "q": "Phương trình $x^2+x+1=0$ có nghiệm thực không?",
     "ans": "Không ($\\Delta=-3<0$)",
     "sol": "$\\Delta=1-4=-3$."
    }
   ],
   "Tầng 2 – Nắm vững": [
    {
     "q": "Giải $2x^2-5x+2=0$",
     "ans": "$S=\\{\\dfrac12;2\\}$",
     "sol": "$\\Delta=25-16=9$; $x=\\dfrac{5\\pm3}{4}$."
    },
    {
     "q": "Giải $3x^2-x-2=0$",
     "ans": "$S=\\{-\\dfrac23;1\\}$",
     "sol": "$\\Delta=1+24=25$; $x=\\dfrac{1\\pm5}{6}$."
    },
    {
     "q": "Giải $x^2-4x+4=0$",
     "ans": "$S=\\{2\\}$",
     "sol": "$\\Delta=0$."
    }
   ],
   "Tầng 3 – Luyện thi": [
    {
     "q": "$x_1,x_2$ là nghiệm $x^2-5x+6=0$. Tính $x_1^2+x_2^2$",
     "ans": "$13$",
     "sol": "$s^2-2p=25-12$."
    },
    {
     "q": "Tìm $m$ để $x^2-2x+m=0$ vô nghiệm",
     "ans": "$m>1$",
     "sol": "$\\Delta'=1-m<0$."
    },
    {
     "q": "Tìm $m$ để $x^2-2x+m=0$ có nghiệm kép",
     "ans": "$m=1$",
     "sol": "$\\Delta'=0$."
    }
   ]
  },
  "selfcheck": [
   {
    "q": "Vì sao điều kiện là $a\\ne0$?",
    "a": "Nếu $a=0$ phương trình không còn là bậc hai."
   },
   {
    "q": "$\\Delta<0$ nghĩa là gì?",
    "a": "Không có nghiệm thực."
   },
   {
    "q": "Viète cho gì?",
    "a": "Tổng $-\\dfrac ba$ và tích $\\dfrac ca$ của hai nghiệm."
   }
  ]
 },
 "g10-ham-bac-hai": {
  "prereq": [
   "Giải phương trình bậc hai.",
   "Tọa độ điểm trên mặt phẳng Oxy; vẽ đồ thị hàm bậc nhất.",
   "Tính giá trị hàm số: thay $x$ để tìm $y$."
  ],
  "intro": [
   "Hàm số bậc hai: $y=ax^2+bx+c$ ($a\\ne0$). Đồ thị là một đường **parabol** đối xứng qua một đường thẳng đứng gọi là *trục đối xứng*.",
   "**Dấu của $a$ quyết định hướng:** $a>0$ bề lõm hướng lên (có điểm thấp nhất – giá trị nhỏ nhất); $a<0$ bề lõm hướng xuống (có điểm cao nhất – giá trị lớn nhất).",
   "**Đỉnh** là điểm đổi chiều của parabol: $I\\left(-\\dfrac b{2a};\\,-\\dfrac\\Delta{4a}\\right)$. Trục đối xứng là $x=-\\dfrac b{2a}$. Mẹo nhớ: tính $x_I$ trước, rồi **thay vào hàm** để lấy $y_I$ – cách này không cần nhớ công thức thứ hai."
  ],
  "symbols": [
   {
    "s": "$I(x_I;y_I)$",
    "d": "Tọa độ đỉnh parabol."
   },
   {
    "s": "Giao Ox",
    "d": "Nghiệm của $ax^2+bx+c=0$ (đặt $y=0$)."
   },
   {
    "s": "Giao Oy",
    "d": "Điểm $(0;c)$ (đặt $x=0$)."
   }
  ],
  "types": [
   {
    "name": "Tìm đỉnh, trục đối xứng, giao điểm",
    "signs": "Đề cho $y=ax^2+bx+c$ và hỏi tọa độ đặc biệt.",
    "method": [
     "Tính $x_I=-\\dfrac b{2a}$.",
     "Thay vào hàm để tính $y_I$.",
     "Giao Ox: giải $y=0$; giao Oy: $(0;c)$."
    ]
   },
   {
    "name": "Giá trị lớn nhất/nhỏ nhất trên $\\mathbb R$",
    "signs": "Hỏi GTNN hoặc GTLN của hàm bậc hai.",
    "method": [
     "Nếu $a>0$ thì GTNN $=y_I$ tại $x_I$; nếu $a<0$ thì GTLN $=y_I$."
    ]
   }
  ],
  "examples": [
   {
    "title": "Đỉnh và giao điểm",
    "q": "Cho $y=x^2-4x+3$. Tìm đỉnh, giao với hai trục.",
    "steps": [
     {
      "do": "$a=1>0$: bề lõm hướng lên.",
      "why": "Xác định hướng."
     },
     {
      "do": "$x_I=-\\dfrac{-4}{2\\cdot1}=2$.",
      "why": "Công thức $-\\dfrac b{2a}$."
     },
     {
      "do": "$y_I=2^2-4\\cdot2+3=-1$, đỉnh $I(2;-1)$.",
      "why": "Thay $x_I$ vào hàm."
     },
     {
      "do": "Giao Oy: $(0;3)$. Giao Ox: $x^2-4x+3=0\\Rightarrow x=1$ hoặc $x=3$.",
      "why": "Đặt $x=0$ và $y=0$."
     }
    ],
    "check": "Đối xứng: $1$ và $3$ cách đều $x=2$ ✓; $y(1)=0$, $y(3)=0$ ✓",
    "ans": "$I(2;-1)$; Ox: $(1;0),(3;0)$; Oy: $(0;3)$",
    "level": "Tầng 1"
   },
   {
    "title": "Hệ số $a$ âm",
    "q": "Cho $y=-x^2+2x+3$. Tìm đỉnh và GTLN.",
    "steps": [
     {
      "do": "$a=-1<0$: bề lõm hướng xuống.",
      "why": "Có GTLN."
     },
     {
      "do": "$x_I=-\\dfrac{2}{2\\cdot(-1)}=1$.",
      "why": "Chú ý dấu."
     },
     {
      "do": "$y_I=-1+2+3=4$.",
      "why": "Thay vào."
     }
    ],
    "check": "Nghiệm: $-1$ và $3$, trung điểm $1$ ✓",
    "ans": "$I(1;4)$, GTLN $=4$ tại $x=1$",
    "level": "Tầng 2"
   },
   {
    "title": "Tìm GTNN",
    "q": "Tìm GTNN của $y=x^2-6x+11$.",
    "steps": [
     {
      "do": "$a=1>0$ nên có GTNN tại đỉnh.",
      "why": "Hướng lên."
     },
     {
      "do": "$x_I=3$, $y_I=9-18+11=2$.",
      "why": "Thay vào."
     }
    ],
    "check": "Viết $y=(x-3)^2+2\\ge2$ ✓",
    "ans": "GTNN $=2$ tại $x=3$",
    "level": "Tầng 3"
   }
  ],
  "casio": {
   "when": "Tính nhanh $y$ tại một giá trị $x$ để kiểm tra điểm trên parabol.",
   "steps": [
    "Dùng **Calculate** với biểu thức đã thay $x$, hoặc chức năng bảng giá trị (Table) nếu máy có."
   ],
   "limit": "Bảng giá trị chỉ cho một số điểm, không tự chứng minh đỉnh. Chưa thử trên máy thật."
  },
  "mistakes": [
   "Quên dấu trừ: $x_I=-\\dfrac b{2a}$.",
   "Tính sai $y_I$ khi $x_I$ âm hoặc phân số.",
   "Nhầm $a<0$ có GTNN.",
   "Nhầm giao Ox với giao Oy."
  ],
  "practice": {
   "Tầng 1 – Mất gốc": [
    {
     "q": "Parabol $y=2x^2-3x+1$ bề lõm hướng nào?",
     "ans": "Hướng lên ($a=2>0$)",
     "sol": "Nhìn dấu $a$."
    },
    {
     "q": "Giao Oy của $y=x^2-4x+3$",
     "ans": "$(0;3)$",
     "sol": "Đặt $x=0$."
    }
   ],
   "Tầng 2 – Nắm vững": [
    {
     "q": "Đỉnh của $y=-2x^2+4x+1$",
     "ans": "$I(1;3)$",
     "sol": "$x_I=-\\dfrac{4}{-4}=1$; $y_I=-2+4+1=3$."
    },
    {
     "q": "Đỉnh của $y=-x^2+2x+3$",
     "ans": "$I(1;4)$",
     "sol": "$x_I=1$, $y_I=4$."
    }
   ],
   "Tầng 3 – Luyện thi": [
    {
     "q": "GTNN của $y=x^2-6x+11$",
     "ans": "$2$",
     "sol": "$(x-3)^2+2$."
    },
    {
     "q": "Tìm $m$ để parabol $y=x^2-2x+m$ cắt trục Ox tại hai điểm phân biệt",
     "ans": "$m<1$",
     "sol": "Hoành độ giao điểm là nghiệm $x^2-2x+m=0$; cần $\\Delta'=1-m>0$."
    }
   ]
  },
  "selfcheck": [
   {
    "q": "Làm sao biết parabol có GTNN hay GTLN?",
    "a": "Xem dấu $a$: $a>0$ có GTNN, $a<0$ có GTLN."
   },
   {
    "q": "Tìm giao với trục Ox ra sao?",
    "a": "Giải $ax^2+bx+c=0$."
   }
  ]
 }
};
