import { useEventListener } from 'expo'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useMemo, useState, useEffect } from 'react'
import {
  ActivityIndicator,
  Pressable,
  View,
  Text,
  TouchableOpacity,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { clsx } from 'clsx'
import type { VideoPlayer, VideoPlayerStatus } from 'expo-video'
import { Colors } from '@/constants/Colors'

// expo-video is controlled by assigning to player properties, but React Compiler
// skips components that assign to a value returned from a hook

function setNowPlayingNotification(player: VideoPlayer, enabled: boolean) {
  player.showNowPlayingNotification = enabled
}

function toggleMuted(player: VideoPlayer) {
  player.muted = !player.muted
}

export default function Video({
  title,
  isAudioOnly = false,
  src,
  width,
  height,
  className,
}: {
  isAudioOnly?: boolean
  src: string
  width: number
  height: number
  title?: string
  className?: string
}) {
  const [showControls, setShowControls] = useState(true)
  const [muted, setMuted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [status, setStatus] = useState<VideoPlayerStatus>('idle')
  const [buffering, setBuffering] = useState(false)

  const spinnerOpacity = useSharedValue(0)
  const bufferBarWidth = useSharedValue(0)
  const playbackBarWidth = useSharedValue(0)

  // Show spinner when loading initially or buffering mid-playback
  const showSpinner = status === 'loading' || buffering

  useEffect(() => {
    spinnerOpacity.value = withTiming(showSpinner ? 1 : 0, { duration: 200 })
  }, [showSpinner, spinnerOpacity])

  const spinnerStyle = useAnimatedStyle(() => ({
    opacity: spinnerOpacity.value,
  }))

  const bufferBarStyle = useAnimatedStyle(() => ({
    width: `${bufferBarWidth.value}%` as `${number}%`,
  }))

  const playbackBarStyle = useAnimatedStyle(() => ({
    width: `${playbackBarWidth.value}%` as `${number}%`,
  }))

  const source = useMemo(
    () => ({
      uri: src,
      metadata: {
        title: title ?? `WAFRN ${isAudioOnly ? 'audio' : 'video'}`,
      },
    }),
    [src, title, isAudioOnly],
  )

  const player = useVideoPlayer(source, (p) => {
    p.staysActiveInBackground = true
    p.bufferOptions = {
      preferredForwardBufferDuration: 3, // buffer only (as max) the next 3 seconds
    }
    p.loop = true
    p.timeUpdateEventInterval = 1
  })

  useEventListener(player, 'statusChange', (ev) => setStatus(ev.status))
  useEventListener(player, 'playingChange', (ev) => {
    setIsPlaying(ev.isPlaying)
    if (ev.isPlaying) {
      setNowPlayingNotification(player, true)
    }
  })
  useEventListener(player, 'playToEnd', () => {
    setNowPlayingNotification(player, false)
  })
  useEventListener(player, 'timeUpdate', (ev) => {
    // Only update currentTime state when controls are visible (bars are updated with animations)
    if (showControls) {
      setCurrentTime(ev.currentTime)
    }

    // Video is buffering mid-playback if buffer position hasn't advanced past current time (with 1s margin)
    // but there is already some buffering from starting the video
    setBuffering(
      ev.bufferedPosition >= 0 && ev.bufferedPosition < ev.currentTime + 1,
    )

    // If we have an actual video with actual duration
    // Animate progress bars on the UI thread with no re-renders in React
    if (duration > 0) {
      const bufferPct = Math.min((ev.bufferedPosition / duration) * 100, 100)
      bufferBarWidth.value = withTiming(bufferPct, { duration: 300 })

      const playbackPct = Math.min((ev.currentTime / duration) * 100, 100)
      playbackBarWidth.value = withTiming(playbackPct, { duration: 300 })
    }
  })
  useEventListener(player, 'sourceLoad', (ev) => setDuration(ev.duration))
  useEventListener(player, 'mutedChange', (ev) => setMuted(ev.muted))

  function togglePlay() {
    if (isPlaying) {
      player.pause()
    } else {
      player.play()
    }
  }

  function toggleMute() {
    toggleMuted(player)
  }

  function skipForward() {
    player.seekBy(5)
  }

  function skipBackward() {
    player.seekBy(-5)
  }

  useEffect(() => {
    // when video is playing, hide controls automatically after 3 seconds
    const timer = setTimeout(() => {
      if (showControls && isPlaying) {
        setShowControls(false)
      }
    }, 3000)

    return () => clearTimeout(timer)
  }, [showControls, isPlaying])

  function formatTime(seconds: number) {
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = Math.floor(seconds % 60)
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  return (
    <View className={clsx(className, 'relative')}>
      <VideoView
        nativeControls={false}
        style={{ width, height }}
        player={player}
        allowsPictureInPicture={false}
        fullscreenOptions={{ enable: true }}
      />

      <Animated.View
        pointerEvents="none"
        style={spinnerStyle}
        className="z-20 absolute inset-0 bottom-6 items-center justify-center"
      >
        <View className="bg-black/30 rounded-full p-3">
          <ActivityIndicator size={40} color={Colors.loading} />
        </View>
      </Animated.View>

      <View className="z-20 absolute bottom-0 left-0 right-0 h-0.5 bg-white/20">
        <Animated.View
          style={bufferBarStyle}
          className="absolute inset-y-0 left-0 bg-white/40 rounded-r-full"
        />
        <Animated.View
          style={playbackBarStyle}
          className="absolute inset-y-0 left-0 bg-cyan-400/80 rounded-r-full"
        />
      </View>

      <Pressable
        onPress={() => {
          if (!showControls) {
            setCurrentTime(player.currentTime)
          }
          setShowControls(!showControls)
        }}
        className={clsx('z-10 absolute inset-0 justify-between p-4', {
          'bg-black/50': showControls,
        })}
      >
        {showControls && (
          <>
            <View className="flex-1 justify-center items-center">
              <View className="flex-row items-center gap-5">
                <TouchableOpacity
                  onPress={skipBackward}
                  accessibilityLabel="Skip back 5 seconds"
                  className="bg-black/70 rounded-full p-4"
                >
                  <Ionicons name="play-back" size={24} color="white" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={togglePlay}
                  accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                  className="bg-black/70 rounded-full p-5"
                >
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={32}
                    color="white"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={skipForward}
                  accessibilityLabel="Skip forward 5 seconds"
                  className="bg-black/70 rounded-full p-4"
                >
                  <Ionicons name="play-forward" size={24} color="white" />
                </TouchableOpacity>
              </View>
            </View>
            <View className="flex-row justify-between items-center">
              <Text className="text-white shrink">
                {formatTime(currentTime)} / {formatTime(duration)}
              </Text>
              <View className="flex-row gap-4">
                <TouchableOpacity
                  onPress={toggleMute}
                  accessibilityLabel={muted ? 'Unmute' : 'Mute'}
                >
                  <Ionicons
                    name={muted ? 'volume-mute' : 'volume-high'}
                    size={20}
                    color="white"
                  />
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </Pressable>
    </View>
  )
}
