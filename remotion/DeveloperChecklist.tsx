import {Video} from "@remotion/media";
import {
  AbsoluteFill,
  Easing,
  Interactive,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import captions from "./developer-checklist-captions.json";

type Props = {
  readonly title: string;
  readonly accent: string;
  readonly speakerFile: string;
};

const CheckRow = ({text, top, accent}: {text: string; top: number; accent: string}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  return (
    <Interactive.Div
      name="核查项"
      style={{
        position: "absolute",
        top,
        left: 40,
        right: 40,
        height: 76,
        display: "flex",
        alignItems: "center",
        gap: 26,
        color: "#F3F7FF",
        fontSize: 49,
        fontWeight: 700,
        opacity: interpolate(frame, [0, 0.23 * fps], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
        translate: interpolate(frame, [0, 0.28 * fps], ["0px 18px", "0px 0px"], {
          easing: Easing.bezier(0.16, 1, 0.3, 1),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
      }}
    >
      <span aria-hidden style={{width: 13, height: 13, backgroundColor: accent, borderRadius: 3}} />
      <span>{text}</span>
    </Interactive.Div>
  );
};

const SpeechCaptions = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const time = frame * 1000 / fps;
  const caption = captions.find(({startMs, endMs}) => time >= startMs && time < endMs);

  return caption ? (
    <div style={{position: "absolute", left: 86, right: 86, bottom: 94, textAlign: "center"}}>
      <span style={{
        background: "rgba(0, 0, 0, 0.60)",
        padding: "0 7px",
        color: "#FFFFFF",
        fontSize: 46,
        fontWeight: 700,
        lineHeight: 1.2,
        whiteSpace: "pre-wrap",
      }}>
        {caption.text.trim()}
      </span>
    </div>
  ) : null;
};

export const DeveloperChecklist = ({title, accent, speakerFile}: Props) => {
  const {fps} = useVideoConfig();

  return (
    <AbsoluteFill style={{
      background: "radial-gradient(ellipse at 90% 0%, #183B65 0%, #0A1728 52%, #081421 100%)",
      color: "#F3F7FF",
      fontFamily: '"Microsoft YaHei", "Noto Sans SC", sans-serif',
    }}>
      <Interactive.Div name="主标题" style={{
        position: "absolute", left: 86, top: 135, fontSize: 83, fontWeight: 800,
        letterSpacing: 3, lineHeight: 1.2,
      }}>
        {title}
      </Interactive.Div>
      <Interactive.Div name="标题副句" style={{
        position: "absolute", left: 90, top: 252, fontSize: 43, color: "#AAC5EA", fontWeight: 600,
      }}>
        看团队，也看项目
      </Interactive.Div>
      <div style={{
        position: "absolute", top: 105, right: 83, width: 216, height: 216,
        borderRadius: "50%", overflow: "hidden", border: "5px solid #FFFFFF",
      }}>
        <Video
          name="右上角人物口播"
          src={staticFile(speakerFile)}
          objectFit="cover"
          style={{width: "100%", height: "100%"}}
        />
      </div>

      <div style={{
        position: "absolute", top: 366, left: 86, right: 86, height: 358,
        borderRadius: 26, backgroundColor: "#12253D", border: "1px solid #28415D",
      }}>
        <Interactive.Div name="团队标题" style={{
          position: "absolute", left: 40, top: 26, fontSize: 40, fontWeight: 700, color: "#79B6FF",
        }}>
          团队
        </Interactive.Div>
        <Sequence name="工程师" layout="none" from={Math.round(1.42 * fps)}>
          <CheckRow text="工程师" accent={accent} top={96} />
        </Sequence>
        <Sequence name="施工人员" layout="none" from={Math.round(3.16 * fps)}>
          <CheckRow text="施工人员" accent={accent} top={175} />
        </Sequence>
        <Sequence name="设计师" layout="none" from={Math.round(4.70 * fps)}>
          <CheckRow text="设计师" accent={accent} top={254} />
        </Sequence>
      </div>

      <div style={{
        position: "absolute", top: 758, left: 86, right: 86, height: 279,
        borderRadius: 26, backgroundColor: "#12253D", border: "1px solid #28415D",
      }}>
        <Interactive.Div name="项目标题" style={{
          position: "absolute", left: 40, top: 26, fontSize: 40, fontWeight: 700, color: "#79B6FF",
        }}>
          项目
        </Interactive.Div>
        <Sequence name="开发用地" layout="none" from={Math.round(7.42 * fps)}>
          <CheckRow text="开发用地" accent={accent} top={96} />
        </Sequence>
        <Sequence name="自有楼盘" layout="none" from={Math.round(8.86 * fps)}>
          <CheckRow text="自有楼盘" accent={accent} top={175} />
        </Sequence>
      </div>
      <SpeechCaptions />
    </AbsoluteFill>
  );
};
