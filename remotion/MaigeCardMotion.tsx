import {type ReactNode} from "react";
import {AbsoluteFill, CanvasImage, Easing, Interactive, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";

type Props = {
  readonly title: string;
  readonly team: string;
  readonly project: string;
  readonly avatar: string;
};

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

const Widget = ({heading, detail, color, children}: {
  heading: string;
  detail: string;
  color: string;
  children: ReactNode;
}) => (
  <div style={{
    width: 360,
    height: 274,
    boxSizing: "border-box",
    position: "relative",
    borderRadius: 48,
    padding: "23px 25px",
    border: "2px solid rgba(255,255,255,.94)",
    background: "linear-gradient(150deg, #FFFFFF 20%, #EDF0F7 100%)",
    boxShadow: "0 28px 42px -20px rgba(31, 54, 111, .44), inset 0 -6px 12px rgba(55,70,108,.05)",
  }}>
    <div style={{
      height: 111,
      borderRadius: 30,
      background: color,
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "inset 0 1px 1px #FFFFFF9E",
    }}>
      {children}
    </div>
    <div style={{marginTop: 17, fontSize: 52, fontWeight: 800, lineHeight: 1.05, color: "#111A32"}}>
      {heading}
    </div>
    <div style={{marginTop: 8, fontSize: 24, fontWeight: 600, lineHeight: 1.23, color: "#45546D"}}>
      {detail}
    </div>
  </div>
);

const TeamGraphic = () => (
  <div aria-hidden style={{display: "flex", alignItems: "center", gap: 7}}>
    <div style={{width: 40, height: 50, borderRadius: 14, background: "#EEE9FFE6", boxShadow: "0 8px 15px #12163A4D", rotate: "-12deg"}} />
    <div style={{width: 46, height: 62, borderRadius: 16, background: "#FFFFFF", boxShadow: "0 8px 16px #12163A50", zIndex: 1}} />
    <div style={{width: 40, height: 50, borderRadius: 14, background: "#CAD2FFE6", boxShadow: "0 8px 15px #12163A4D", rotate: "12deg"}} />
  </div>
);

const ProjectGraphic = () => (
  <div aria-hidden style={{position: "relative", width: 118, height: 68}}>
    <div style={{
      position: "absolute", left: 11, bottom: 2, width: 102, height: 40, borderRadius: 13,
      background: "#6382FFD9", rotate: "-10deg", boxShadow: "0 6px 13px #24316C4D",
    }} />
    <div style={{
      position: "absolute", left: 15, top: 2, width: 98, height: 51, borderRadius: 13,
      background: "linear-gradient(130deg, #FFFFFFED, #CBE7FFFF)", rotate: "-10deg",
      boxShadow: "0 2px 14px #2F4B9033", display: "flex", flexDirection: "column",
      boxSizing: "border-box", padding: "12px 16px", gap: 7,
    }}>
      <span style={{width: 62, height: 3, borderRadius: 2, background: "#4967BF"}} />
      <span style={{width: 42, height: 3, borderRadius: 2, background: "#7392DA"}} />
    </div>
  </div>
);

export const MaigeCardMotion = ({title, team, project, avatar}: Props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  return (
    <AbsoluteFill style={{
      overflow: "hidden",
      background: "radial-gradient(ellipse at 50% 45%, #FCFDFF 0%, #F1F3F9 52%, #E6EAF3 100%)",
      fontFamily: '"Microsoft YaHei", sans-serif',
    }}>
      <style>{`@font-face{font-family:MaigeSong;src:url("${staticFile("maige-motion-title.ttf")}") format("truetype");}`}</style>
      <Interactive.Div name="标题" style={{
        position: "absolute", top: 215, left: 0, right: 0, textAlign: "center",
        fontFamily: 'MaigeSong, "Microsoft YaHei", serif',
        fontSize: 97, color: "#131F3D", fontWeight: 500, letterSpacing: -3,
      }}>
        {title}
      </Interactive.Div>

      <Interactive.Div name="开场短句" style={{
        position: "absolute", left: 0, right: 0, top: 726, textAlign: "center",
        fontSize: 45, fontWeight: 700, color: "#405376",
        opacity: interpolate(frame, [0, .13 * fps, .54 * fps, .83 * fps], [0, 1, 1, 0], clamp),
        translate: `0px ${interpolate(frame, [0, .22 * fps, .54 * fps, .83 * fps], [17, 0, 0, -18], {
          ...clamp, easing: Easing.bezier(.21, .79, .23, 1),
        })}px`,
      }}>
        先看团队，再看项目
      </Interactive.Div>

      <Interactive.Div name="三张卡片一起收拢" style={{
        position: "absolute", top: 754, left: "50%", width: 0, height: 0,
        perspective: 1000, transformOrigin: "center",
        translate: `${interpolate(
          frame, [1.29 * fps, 1.92 * fps, 2.12 * fps, 2.77 * fps, 3.06 * fps, 3.67 * fps],
          [0, -214, -214, 219, 219, 0],
          {...clamp, easing: Easing.bezier(.25, .08, .26, 1)},
        )}px ${interpolate(frame, [3.06 * fps, 3.67 * fps], [0, -29], {
          ...clamp, easing: Easing.bezier(.25, .08, .26, 1),
        })}px`,
        scale: interpolate(frame, [3.06 * fps, 3.67 * fps], [1, .82], {
          ...clamp, easing: Easing.bezier(.20, .78, .23, 1),
        }),
      }}>
        <Interactive.Div name="右侧项目卡" style={{
          position: "absolute", left: 174, top: -137, transformOrigin: "left center",
          opacity: interpolate(frame, [1.32 * fps, 1.53 * fps], [0, 1], clamp),
          translate: `${interpolate(frame, [1.32 * fps, 1.93 * fps], [460, 0], {
            ...clamp, easing: Easing.bezier(.19, .74, .22, 1),
          })}px ${interpolate(frame, [1.32 * fps, 1.93 * fps], [28, 0], {
            ...clamp, easing: Easing.bezier(.19, .74, .22, 1),
          })}px`,
          scale: interpolate(frame, [1.32 * fps, 1.93 * fps], [.89, 1], {
            ...clamp, easing: Easing.bezier(.24, .62, .27, 1),
          }),
          rotate: `y ${interpolate(frame, [1.32 * fps, 1.92 * fps], [-26, 0], {
            ...clamp, easing: Easing.bezier(.21, .77, .24, 1),
          })}deg`,
          filter: `blur(${interpolate(frame, [1.32 * fps, 1.46 * fps, 1.92 * fps], [0, 12, 0], clamp)}px)`,
        }}>
          <Widget heading="项目" detail={project} color="linear-gradient(126deg, #99C5FF, #DAD9FF 56%, #C4DFFF)">
            <ProjectGraphic />
          </Widget>
        </Interactive.Div>

        <Interactive.Div name="左侧团队卡" style={{
          position: "absolute", left: -534, top: -137, transformOrigin: "right center",
          opacity: interpolate(frame, [2.12 * fps, 2.36 * fps], [0, 1], clamp),
          translate: `${interpolate(frame, [2.12 * fps, 2.78 * fps], [-464, 0], {
            ...clamp, easing: Easing.bezier(.19, .74, .22, 1),
          })}px ${interpolate(frame, [2.12 * fps, 2.78 * fps], [24, 0], {
            ...clamp, easing: Easing.bezier(.19, .74, .22, 1),
          })}px`,
          scale: interpolate(frame, [2.12 * fps, 2.78 * fps], [.89, 1], {
            ...clamp, easing: Easing.bezier(.24, .62, .27, 1),
          }),
          rotate: `y ${interpolate(frame, [2.12 * fps, 2.77 * fps], [26, 0], {
            ...clamp, easing: Easing.bezier(.21, .77, .24, 1),
          })}deg`,
          filter: `blur(${interpolate(frame, [2.12 * fps, 2.26 * fps, 2.77 * fps], [0, 12, 0], clamp)}px)`,
        }}>
          <Widget heading="团队" detail={team} color="linear-gradient(125deg, #263CAA, #586FFF 59%, #B18BD7)">
            <TeamGraphic />
          </Widget>
        </Interactive.Div>

        <Interactive.Div name="中间人物头像" style={{
          position: "absolute", top: -102, left: -102, width: 204, height: 204,
          borderRadius: 66, boxSizing: "border-box", padding: 17,
          border: "2px solid white", background: "linear-gradient(150deg,#FFFFFF,#E9EEF8)",
          boxShadow: "0 26px 44px -22px #344D876E",
          opacity: interpolate(frame, [.78 * fps, 1.04 * fps], [0, 1], clamp),
          scale: interpolate(frame, [.77 * fps, 1.02 * fps, 1.22 * fps], [.67, 1.045, 1], {
            ...clamp, easing: Easing.bezier(.22, .65, .29, 1),
          }),
          filter: `blur(${interpolate(
            frame, [1.36 * fps, 1.5 * fps, 1.94 * fps, 2.16 * fps, 2.34 * fps, 2.78 * fps],
            [0, 6, 0, 0, 6, 0], clamp,
          )}px)`,
        }}>
          <CanvasImage name="麦哥头像" src={staticFile(avatar)} style={{
            width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%",
          }} />
        </Interactive.Div>
      </Interactive.Div>
    </AbsoluteFill>
  );
};
