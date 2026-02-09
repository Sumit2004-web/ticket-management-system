import { Body, Controller, Post } from '@nestjs/common';
import { SmsService } from './sms.service';

@Controller('sms')
export class SmsController {
  constructor(private readonly smsService: SmsService) {}

  // @Post('test')
  // async testSms(@Body() body: { mobile: string }) {
  //   const message = 'Your OTP is 123456. Do not share it with anyone.';

  //   const result = await this.smsService.send(
  //     body.mobile,
  //     message,
  //   );

  //   return {
  //     success: true,
  //     gatewayResponse: result,
  //   };
  // }
}
