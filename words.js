// IELTS core vocabulary — word, phonetic, Chinese meaning, example, topic
const WORDS = [
 {
  "word": "abandon",
  "phonetic": "/əˈbændən/",
  "meaning": "放弃；抛弃",
  "example": "They had to abandon the plan.",
  "topic": "通用"
 },
 {
  "word": "ability",
  "phonetic": "/əˈbɪləti/",
  "meaning": "能力",
  "example": "She has the ability to lead.",
  "topic": "通用"
 },
 {
  "word": "absorb",
  "phonetic": "/əbˈzɔːb/",
  "meaning": "吸收；使专心",
  "example": "Plants absorb sunlight.",
  "topic": "科学"
 },
 {
  "word": "abstract",
  "phonetic": "/ˈæbstrækt/",
  "meaning": "抽象的",
  "example": "Abstract ideas are hard to explain.",
  "topic": "学术"
 },
 {
  "word": "academic",
  "phonetic": "/ˌækəˈdemɪk/",
  "meaning": "学术的",
  "example": "Academic writing requires evidence.",
  "topic": "教育"
 },
 {
  "word": "access",
  "phonetic": "/ˈækses/",
  "meaning": "进入；获取",
  "example": "Students have access to the library.",
  "topic": "通用"
 },
 {
  "word": "accommodate",
  "phonetic": "/əˈkɒmədeɪt/",
  "meaning": "容纳；适应",
  "example": "The hall can accommodate 500 people.",
  "topic": "通用"
 },
 {
  "word": "accompany",
  "phonetic": "/əˈkʌmpəni/",
  "meaning": "陪伴",
  "example": "He accompanied her to the airport.",
  "topic": "通用"
 },
 {
  "word": "accomplish",
  "phonetic": "/əˈkʌmplɪʃ/",
  "meaning": "完成；实现",
  "example": "We accomplished our goal.",
  "topic": "通用"
 },
 {
  "word": "account",
  "phonetic": "/əˈkaʊnt/",
  "meaning": "账户；叙述",
  "example": "Open a bank account.",
  "topic": "经济"
 },
 {
  "word": "accurate",
  "phonetic": "/ˈækjərət/",
  "meaning": "准确的",
  "example": "The data is accurate.",
  "topic": "学术"
 },
 {
  "word": "achieve",
  "phonetic": "/əˈtʃiːv/",
  "meaning": "实现；达到",
  "example": "You can achieve anything with effort.",
  "topic": "通用"
 },
 {
  "word": "acknowledge",
  "phonetic": "/əkˈnɒlɪdʒ/",
  "meaning": "承认；致谢",
  "example": "He acknowledged his mistake.",
  "topic": "通用"
 },
 {
  "word": "acquire",
  "phonetic": "/əˈkwaɪə/",
  "meaning": "获得；习得",
  "example": "Children acquire language quickly.",
  "topic": "教育"
 },
 {
  "word": "adapt",
  "phonetic": "/əˈdæpt/",
  "meaning": "适应；改编",
  "example": "Animals adapt to their environment.",
  "topic": "环境"
 },
 {
  "word": "adequate",
  "phonetic": "/ˈædɪkwət/",
  "meaning": "足够的",
  "example": "We have adequate time.",
  "topic": "通用"
 },
 {
  "word": "adjust",
  "phonetic": "/əˈdʒʌst/",
  "meaning": "调整",
  "example": "Adjust the seat to your height.",
  "topic": "通用"
 },
 {
  "word": "administrate",
  "phonetic": "/ədˈmɪnɪstreɪt/",
  "meaning": "管理",
  "example": "She administrates the programme.",
  "topic": "政府"
 },
 {
  "word": "advocate",
  "phonetic": "/ˈædvəkeɪt/",
  "meaning": "提倡；拥护者",
  "example": "He advocates free education.",
  "topic": "社会"
 },
 {
  "word": "affect",
  "phonetic": "/əˈfekt/",
  "meaning": "影响",
  "example": "Weather affects our mood.",
  "topic": "通用"
 },
 {
  "word": "allocate",
  "phonetic": "/ˈæləkeɪt/",
  "meaning": "分配",
  "example": "Allocate resources wisely.",
  "topic": "经济"
 },
 {
  "word": "alternative",
  "phonetic": "/ɔːlˈtɜːnətɪv/",
  "meaning": "替代方案",
  "example": "There is no alternative.",
  "topic": "通用"
 },
 {
  "word": "analyse",
  "phonetic": "/ˈænəlaɪz/",
  "meaning": "分析",
  "example": "Analyse the results carefully.",
  "topic": "学术"
 },
 {
  "word": "annual",
  "phonetic": "/ˈænjuəl/",
  "meaning": "每年的",
  "example": "The annual report is out.",
  "topic": "通用"
 },
 {
  "word": "anticipate",
  "phonetic": "/ænˈtɪsɪpeɪt/",
  "meaning": "预料",
  "example": "We anticipate growth.",
  "topic": "经济"
 },
 {
  "word": "apparent",
  "phonetic": "/əˈpærənt/",
  "meaning": "明显的",
  "example": "The problem is apparent.",
  "topic": "通用"
 },
 {
  "word": "approach",
  "phonetic": "/əˈprəʊtʃ/",
  "meaning": "方法；接近",
  "example": "A new approach to learning.",
  "topic": "学术"
 },
 {
  "word": "appropriate",
  "phonetic": "/əˈprəʊpriət/",
  "meaning": "适当的",
  "example": "Wear appropriate clothes.",
  "topic": "通用"
 },
 {
  "word": "approximate",
  "phonetic": "/əˈprɒksɪmət/",
  "meaning": "大约的",
  "example": "The approximate cost is $100.",
  "topic": "通用"
 },
 {
  "word": "argue",
  "phonetic": "/ˈɑːɡjuː/",
  "meaning": "争论；主张",
  "example": "Scholars argue that climate is changing.",
  "topic": "学术"
 },
 {
  "word": "aspect",
  "phonetic": "/ˈæspekt/",
  "meaning": "方面",
  "example": "Consider every aspect.",
  "topic": "通用"
 },
 {
  "word": "assess",
  "phonetic": "/əˈses/",
  "meaning": "评估",
  "example": "Assess the risks first.",
  "topic": "学术"
 },
 {
  "word": "assign",
  "phonetic": "/əˈsaɪn/",
  "meaning": "分配；指派",
  "example": "Assign tasks to the team.",
  "topic": "通用"
 },
 {
  "word": "assist",
  "phonetic": "/əˈsɪst/",
  "meaning": "帮助",
  "example": "Volunteers assist the elderly.",
  "topic": "社会"
 },
 {
  "word": "assume",
  "phonetic": "/əˈsjuːm/",
  "meaning": "假设",
  "example": "Assume the worst case.",
  "topic": "学术"
 },
 {
  "word": "attain",
  "phonetic": "/əˈteɪn/",
  "meaning": "获得；达到",
  "example": "Attain a high score.",
  "topic": "教育"
 },
 {
  "word": "attitude",
  "phonetic": "/ˈætɪtjuːd/",
  "meaning": "态度",
  "example": "A positive attitude helps.",
  "topic": "通用"
 },
 {
  "word": "attribute",
  "phonetic": "/əˈtrɪbjuːt/",
  "meaning": "归因于",
  "example": "Success is attributed to effort.",
  "topic": "学术"
 },
 {
  "word": "available",
  "phonetic": "/əˈveɪləbl/",
  "meaning": "可获得的",
  "example": "Tickets are available online.",
  "topic": "通用"
 },
 {
  "word": "aware",
  "phonetic": "/əˈweə/",
  "meaning": "意识到的",
  "example": "Be aware of the risks.",
  "topic": "通用"
 },
 {
  "word": "benefit",
  "phonetic": "/ˈbenɪfɪt/",
  "meaning": "益处；受益",
  "example": "Exercise benefits health.",
  "topic": "健康"
 },
 {
  "word": "bias",
  "phonetic": "/ˈbaɪəs/",
  "meaning": "偏见",
  "example": "Avoid bias in research.",
  "topic": "学术"
 },
 {
  "word": "biodiversity",
  "phonetic": "/ˌbaɪəʊdaɪˈvɜːsəti/",
  "meaning": "生物多样性",
  "example": "Protect biodiversity.",
  "topic": "环境"
 },
 {
  "word": "budget",
  "phonetic": "/ˈbʌdʒɪt/",
  "meaning": "预算",
  "example": "Stick to your budget.",
  "topic": "经济"
 },
 {
  "word": "capable",
  "phonetic": "/ˈkeɪpəbl/",
  "meaning": "有能力的",
  "example": "She is capable of more.",
  "topic": "通用"
 },
 {
  "word": "capacity",
  "phonetic": "/kəˈpæsəti/",
  "meaning": "容量；能力",
  "example": "The stadium has a large capacity.",
  "topic": "通用"
 },
 {
  "word": "carbon",
  "phonetic": "/ˈkɑːbən/",
  "meaning": "碳",
  "example": "Reduce carbon emissions.",
  "topic": "环境"
 },
 {
  "word": "category",
  "phonetic": "/ˈkætəɡəri/",
  "meaning": "类别",
  "example": "Put it in the right category.",
  "topic": "学术"
 },
 {
  "word": "challenge",
  "phonetic": "/ˈtʃælɪndʒ/",
  "meaning": "挑战",
  "example": "Face the challenge bravely.",
  "topic": "通用"
 },
 {
  "word": "channel",
  "phonetic": "/ˈtʃænl/",
  "meaning": "渠道；频道",
  "example": "A channel for communication.",
  "topic": "媒体"
 },
 {
  "word": "circumstance",
  "phonetic": "/ˈsɜːkəmstəns/",
  "meaning": "情况；环境",
  "example": "Under no circumstances.",
  "topic": "通用"
 },
 {
  "word": "cite",
  "phonetic": "/saɪt/",
  "meaning": "引用",
  "example": "Cite your sources.",
  "topic": "学术"
 },
 {
  "word": "civil",
  "phonetic": "/ˈsɪvl/",
  "meaning": "公民的；民事的",
  "example": "Civil rights matter.",
  "topic": "社会"
 },
 {
  "word": "clarify",
  "phonetic": "/ˈklærɪfaɪ/",
  "meaning": "澄清",
  "example": "Clarify your point.",
  "topic": "学术"
 },
 {
  "word": "climate",
  "phonetic": "/ˈklaɪmət/",
  "meaning": "气候",
  "example": "Climate change is real.",
  "topic": "环境"
 },
 {
  "word": "collapse",
  "phonetic": "/kəˈlæps/",
  "meaning": "倒塌；崩溃",
  "example": "The building collapsed.",
  "topic": "通用"
 },
 {
  "word": "colleague",
  "phonetic": "/ˈkɒliːɡ/",
  "meaning": "同事",
  "example": "My colleague helped me.",
  "topic": "工作"
 },
 {
  "word": "commence",
  "phonetic": "/kəˈmens/",
  "meaning": "开始",
  "example": "The ceremony commences at noon.",
  "topic": "通用"
 },
 {
  "word": "comment",
  "phonetic": "/ˈkɒment/",
  "meaning": "评论",
  "example": "No comment.",
  "topic": "媒体"
 },
 {
  "word": "commission",
  "phonetic": "/kəˈmɪʃn/",
  "meaning": "委员会；佣金",
  "example": "A commission was set up.",
  "topic": "政府"
 },
 {
  "word": "commit",
  "phonetic": "/kəˈmɪt/",
  "meaning": "承诺；犯（罪）",
  "example": "Commit to your studies.",
  "topic": "通用"
 },
 {
  "word": "commodity",
  "phonetic": "/kəˈmɒdəti/",
  "meaning": "商品",
  "example": "Oil is a key commodity.",
  "topic": "经济"
 },
 {
  "word": "communicate",
  "phonetic": "/kəˈmjuːnɪkeɪt/",
  "meaning": "交流",
  "example": "Communicate clearly.",
  "topic": "通用"
 },
 {
  "word": "community",
  "phonetic": "/kəˈmjuːnəti/",
  "meaning": "社区",
  "example": "The local community.",
  "topic": "社会"
 },
 {
  "word": "compensate",
  "phonetic": "/ˈkɒmpenseɪt/",
  "meaning": "补偿",
  "example": "Compensate for the loss.",
  "topic": "经济"
 },
 {
  "word": "compile",
  "phonetic": "/kəmˈpaɪl/",
  "meaning": "汇编",
  "example": "Compile a list.",
  "topic": "学术"
 },
 {
  "word": "complement",
  "phonetic": "/ˈkɒmplɪment/",
  "meaning": "补充",
  "example": "The colours complement each other.",
  "topic": "通用"
 },
 {
  "word": "complex",
  "phonetic": "/ˈkɒmpleks/",
  "meaning": "复杂的",
  "example": "A complex problem.",
  "topic": "通用"
 },
 {
  "word": "component",
  "phonetic": "/kəmˈpəʊnənt/",
  "meaning": "组成部分",
  "example": "A key component.",
  "topic": "科技"
 },
 {
  "word": "comprehensive",
  "phonetic": "/ˌkɒmprɪˈhensɪv/",
  "meaning": "全面的",
  "example": "A comprehensive guide.",
  "topic": "学术"
 },
 {
  "word": "comprise",
  "phonetic": "/kəmˈpraɪz/",
  "meaning": "由…组成",
  "example": "The team comprises ten members.",
  "topic": "学术"
 },
 {
  "word": "concentrate",
  "phonetic": "/ˈkɒnsntreɪt/",
  "meaning": "集中注意力",
  "example": "Concentrate on the task.",
  "topic": "教育"
 },
 {
  "word": "concept",
  "phonetic": "/ˈkɒnsept/",
  "meaning": "概念",
  "example": "A difficult concept.",
  "topic": "学术"
 },
 {
  "word": "conclude",
  "phonetic": "/kənˈkluːd/",
  "meaning": "得出结论",
  "example": "We conclude that it works.",
  "topic": "学术"
 },
 {
  "word": "conduct",
  "phonetic": "/kənˈdʌkt/",
  "meaning": "进行；行为",
  "example": "Conduct an experiment.",
  "topic": "科学"
 },
 {
  "word": "confirm",
  "phonetic": "/kənˈfɜːm/",
  "meaning": "确认",
  "example": "Confirm your booking.",
  "topic": "通用"
 },
 {
  "word": "conflict",
  "phonetic": "/ˈkɒnflɪkt/",
  "meaning": "冲突",
  "example": "Resolve the conflict.",
  "topic": "社会"
 },
 {
  "word": "consent",
  "phonetic": "/kənˈsent/",
  "meaning": "同意",
  "example": "Get consent first.",
  "topic": "社会"
 },
 {
  "word": "consequence",
  "phonetic": "/ˈkɒnsɪkwəns/",
  "meaning": "后果",
  "example": "Face the consequences.",
  "topic": "通用"
 },
 {
  "word": "conserve",
  "phonetic": "/kənˈsɜːv/",
  "meaning": "保护；节约",
  "example": "Conserve water.",
  "topic": "环境"
 },
 {
  "word": "considerable",
  "phonetic": "/kənˈsɪdərəbl/",
  "meaning": "相当大的",
  "example": "A considerable amount.",
  "topic": "通用"
 },
 {
  "word": "consistent",
  "phonetic": "/kənˈsɪstənt/",
  "meaning": "一致的；持续的",
  "example": "Be consistent.",
  "topic": "通用"
 },
 {
  "word": "constant",
  "phonetic": "/ˈkɒnstənt/",
  "meaning": "持续的；常数",
  "example": "Constant change.",
  "topic": "通用"
 },
 {
  "word": "constitute",
  "phonetic": "/ˈkɒnstɪtjuːt/",
  "meaning": "构成",
  "example": "Women constitute half the workforce.",
  "topic": "社会"
 },
 {
  "word": "construct",
  "phonetic": "/kənˈstrʌkt/",
  "meaning": "建造；构建",
  "example": "Construct a bridge.",
  "topic": "科技"
 },
 {
  "word": "consult",
  "phonetic": "/kənˈsʌlt/",
  "meaning": "咨询",
  "example": "Consult a doctor.",
  "topic": "健康"
 },
 {
  "word": "consume",
  "phonetic": "/kənˈsjuːm/",
  "meaning": "消耗；消费",
  "example": "Consume less energy.",
  "topic": "环境"
 },
 {
  "word": "contemporary",
  "phonetic": "/kənˈtemprəri/",
  "meaning": "当代的",
  "example": "Contemporary art.",
  "topic": "文化"
 },
 {
  "word": "context",
  "phonetic": "/ˈkɒntekst/",
  "meaning": "背景；语境",
  "example": "In this context.",
  "topic": "学术"
 },
 {
  "word": "contract",
  "phonetic": "/ˈkɒntrækt/",
  "meaning": "合同；收缩",
  "example": "Sign the contract.",
  "topic": "经济"
 },
 {
  "word": "contradict",
  "phonetic": "/ˌkɒntrəˈdɪkt/",
  "meaning": "矛盾；反驳",
  "example": "The evidence contradicts him.",
  "topic": "学术"
 },
 {
  "word": "contribute",
  "phonetic": "/kənˈtrɪbjuːt/",
  "meaning": "贡献；导致",
  "example": "Contribute to society.",
  "topic": "社会"
 },
 {
  "word": "controversy",
  "phonetic": "/ˈkɒntrəvɜːsi/",
  "meaning": "争议",
  "example": "The topic caused controversy.",
  "topic": "社会"
 },
 {
  "word": "convenient",
  "phonetic": "/kənˈviːniənt/",
  "meaning": "方便的",
  "example": "A convenient location.",
  "topic": "通用"
 },
 {
  "word": "convert",
  "phonetic": "/kənˈvɜːt/",
  "meaning": "转换",
  "example": "Convert files to PDF.",
  "topic": "科技"
 },
 {
  "word": "convince",
  "phonetic": "/kənˈvɪns/",
  "meaning": "说服",
  "example": "Convince me.",
  "topic": "通用"
 },
 {
  "word": "cooperate",
  "phonetic": "/kəʊˈɒpəreɪt/",
  "meaning": "合作",
  "example": "Cooperate with others.",
  "topic": "工作"
 },
 {
  "word": "core",
  "phonetic": "/kɔː/",
  "meaning": "核心",
  "example": "Core values.",
  "topic": "通用"
 },
 {
  "word": "corporate",
  "phonetic": "/ˈkɔːpərət/",
  "meaning": "公司的",
  "example": "Corporate culture.",
  "topic": "经济"
 },
 {
  "word": "correspond",
  "phonetic": "/ˌkɒrəˈspɒnd/",
  "meaning": "对应；通信",
  "example": "Correspond with the data.",
  "topic": "学术"
 },
 {
  "word": "criteria",
  "phonetic": "/kraɪˈtɪəriə/",
  "meaning": "标准（复数）",
  "example": "Meet the criteria.",
  "topic": "学术"
 },
 {
  "word": "crucial",
  "phonetic": "/ˈkruːʃl/",
  "meaning": "至关重要的",
  "example": "A crucial decision.",
  "topic": "通用"
 },
 {
  "word": "culture",
  "phonetic": "/ˈkʌltʃə/",
  "meaning": "文化",
  "example": "Respect other cultures.",
  "topic": "文化"
 },
 {
  "word": "currency",
  "phonetic": "/ˈkʌrənsi/",
  "meaning": "货币",
  "example": "Foreign currency.",
  "topic": "经济"
 },
 {
  "word": "cycle",
  "phonetic": "/ˈsaɪkl/",
  "meaning": "循环；周期",
  "example": "The water cycle.",
  "topic": "科学"
 },
 {
  "word": "data",
  "phonetic": "/ˈdeɪtə/",
  "meaning": "数据",
  "example": "Collect data.",
  "topic": "科技"
 },
 {
  "word": "debate",
  "phonetic": "/dɪˈbeɪt/",
  "meaning": "辩论",
  "example": "A heated debate.",
  "topic": "社会"
 },
 {
  "word": "decade",
  "phonetic": "/ˈdekeɪd/",
  "meaning": "十年",
  "example": "Over the past decade.",
  "topic": "通用"
 },
 {
  "word": "decline",
  "phonetic": "/dɪˈklaɪn/",
  "meaning": "下降；拒绝",
  "example": "Sales declined.",
  "topic": "经济"
 },
 {
  "word": "define",
  "phonetic": "/dɪˈfaɪn/",
  "meaning": "定义",
  "example": "Define the term.",
  "topic": "学术"
 },
 {
  "word": "definite",
  "phonetic": "/ˈdefɪnət/",
  "meaning": "明确的",
  "example": "A definite answer.",
  "topic": "通用"
 },
 {
  "word": "demonstrate",
  "phonetic": "/ˈdemənstreɪt/",
  "meaning": "证明；演示",
  "example": "Demonstrate the method.",
  "topic": "学术"
 },
 {
  "word": "dense",
  "phonetic": "/dens/",
  "meaning": "密集的",
  "example": "A dense population.",
  "topic": "地理"
 },
 {
  "word": "deny",
  "phonetic": "/dɪˈnaɪ/",
  "meaning": "否认",
  "example": "He denied the charge.",
  "topic": "通用"
 },
 {
  "word": "depict",
  "phonetic": "/dɪˈpɪkt/",
  "meaning": "描绘",
  "example": "The painting depicts a village.",
  "topic": "文化"
 },
 {
  "word": "derive",
  "phonetic": "/dɪˈraɪv/",
  "meaning": "源自；获得",
  "example": "Derive benefit from it.",
  "topic": "学术"
 },
 {
  "word": "despite",
  "phonetic": "/dɪˈspaɪt/",
  "meaning": "尽管",
  "example": "Despite the rain, we went.",
  "topic": "通用"
 },
 {
  "word": "detect",
  "phonetic": "/dɪˈtekt/",
  "meaning": "检测；发现",
  "example": "Detect errors early.",
  "topic": "科技"
 },
 {
  "word": "devote",
  "phonetic": "/dɪˈvəʊt/",
  "meaning": "致力于",
  "example": "Devote time to study.",
  "topic": "教育"
 },
 {
  "word": "diminish",
  "phonetic": "/dɪˈmɪnɪʃ/",
  "meaning": "减少；减弱",
  "example": "Returns diminish.",
  "topic": "经济"
 }
];
